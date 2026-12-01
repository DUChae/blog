---
title: "서버리스용 우회 구조를 자체 서버에서 걷어낸 이유"
description: "이미지 압축 요청 하나가 외부 저장소를 두 번 오가고 있었습니다. Vercel에서는 그 구조가 맞았지만, 자체 서버로 옮기자 단계만 남았습니다. 이 글은 그 구조를 걷어내고 압축 API를 단순하게 만든 과정입니다.\n\nVercel 시절의 흐름\n\n이전 구조에서 이미지 한 장이 압축되는 과정은 이랬습니다. 브라우저가 업로드 토큰을 받는 라우트를 부르고, 받은 토..."
date: 2026-11-05T03:01:10.910Z
updatedDate: 2026-11-28T11:04:33.920Z
tags: ["Vercel", "Next.js", "마이그레이션", "서버리스"]
draft: false
source: manual
category: "트러블슈팅·회고"
series: "미디어 최적화 서비스 구축기"
seriesOrder: 3
---

이미지 압축 요청 하나가 외부 저장소를 두 번 오가고 있었습니다. Vercel에서는 그 구조가 맞았지만, 자체 서버로 옮기자 단계만 남았습니다. 이 글은 그 구조를 걷어내고 압축 API를 단순하게 만든 과정입니다.

## Vercel 시절의 흐름

이전 구조에서 이미지 한 장이 압축되는 과정은 이랬습니다. 브라우저가 업로드 토큰을 받는 라우트를 부르고, 받은 토큰으로 Blob 저장소에 직접 올립니다. 그다음 압축 API에 Blob 주소와 옵션을 JSON으로 보냅니다.

서버 쪽은 git 이력에서 읽어 줄이면 이렇습니다.

```ts
// 이전 구조의 압축 API, 줄인 것
const { sourceUrl, filename, mimeType } = await req.json();

const source = await fetch(sourceUrl);              // 서버가 Blob에서 다시 내려받음
const input = Buffer.from(await source.arrayBuffer());

// ... sharp 처리 ...

const blob = await put(outputPath, output, { access: "public" });
await del(sourceUrl);                               // 원본 삭제
return NextResponse.json({ outputUrl: blob.url });
```

서버가 원본을 내려받아 처리하고, 결과를 다시 Blob에 올려 주소만 돌려주는 구조입니다. 결과 파일은 하루에 한 번 도는 크론이 `optimized/` 아래에서 24시간 지난 것을 지웠습니다.

이렇게 한 이유는 프로젝트 문서에 적혀 있습니다. 서버리스 함수에 큰 파일을 요청 본문으로 보내지 않으려는 것이었습니다.

## 자체 서버에서는 단계만 남는다

서버를 직접 운영하면 요청 본문 크기 상한은 서버 설정이 정합니다. 외부 저장소가 대신 막아 주던 문제가 없어졌는데, 그 문제를 피하려고 만든 단계는 그대로였습니다.

토큰을 발급하는 라우트, 브라우저의 직접 업로드, 서버의 재다운로드, 결과 업로드, 원본 삭제, 매일 도는 크론이 모두 외부 저장소와 그 접근 키에 묶여 있었습니다. 자체 서버로 옮기고도 그대로 두면 파일이 서버 밖을 한 바퀴 도는 구조였습니다.

## multipart로 받아 바이너리로 돌려준다

바꾼 구조는 단순합니다. 브라우저가 파일과 옵션을 multipart로 보내고, 서버는 처리한 이미지를 응답 본문으로 돌려줍니다.

```ts
const form = await req.formData();
const file = form.get("file");
const input = Buffer.from(await file.arrayBuffer());

// ... sharp 처리 ...

return new NextResponse(new Uint8Array(output), {
  headers: {
    "Content-Type": outputMime,
    "X-Original-Size": String(originalSize),
    "X-Optimized-Size": String(output.length),
    "Content-Disposition": "attachment",
    "Cache-Control": "no-store",
  },
});
```

크기 정보는 JSON 대신 헤더로 보냅니다. 브라우저는 응답을 `blob:` URL로 만들어 미리보기와 다운로드에 씁니다. 결과는 서버 어디에도 저장되지 않으므로 지울 것도 없습니다.

## 저장이 필요한 곳은 캡처 하나

저장이 필요한 곳이 하나 남았습니다. 웹페이지 캡처는 사용자가 결과에서 영역을 골라 자른 뒤 압축하므로, 서버가 캡처 원본을 들고 있어야 합니다.

캡처 PNG는 서버가 만든 UUID를 파일명으로 컨테이너 볼륨에 저장합니다. 압축 API는 파일 대신 `captureId`를 받을 수 있고, 이 값은 UUID 형식의 정규식을 통과해야만 디스크에 닿습니다. 이 검사가 경로 조작도 함께 막습니다.

```ts
const CAPTURE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
```

정리는 크론 대신 캡처 요청이 올 때 백그라운드로 합니다. 24시간이 지난 파일을 지우되, 프로세스당 10분에 한 번만 돌립니다.

## 서버로 돌아온 책임

얻은 것은 요청이 서버와만 오가는 구조입니다. 외부 저장소의 키, 토큰 라우트, 삭제 단계, 크론이 사라졌고, 저장하는 파일은 캡처 하나뿐입니다. 이 구조로 바꾼 뒤 처리 시간이 얼마나 달라졌는지는 측정하지 않았습니다.

포기한 것도 있습니다. 첫째, 큰 본문을 서버가 직접 받으므로 업로드 상한은 이제 서버 설정이 정합니다. 현재 설정값은 100MB입니다.

둘째, 임시 파일 정리는 캡처 요청이 와야 돕니다. 요청이 없으면 만료된 파일은 디스크에 남고, 마지막 정리 시각을 프로세스 메모리에 두므로 프로세스마다 따로 셉니다.

셋째, 원본 파일 전체를 서버 메모리에 올리는 점은 그대로입니다. 이전 구조도 내려받은 본문을 통째로 메모리에 올렸으므로 새로 생긴 비용은 아닙니다.

---

*이 글은 원래 Velog에 2026-11-05에 올린 글입니다. 원문: [서버리스용 우회 구조를 자체 서버에서 걷어낸 이유](https://velog.io/@du-log/remove-blob-upload-workaround)*
