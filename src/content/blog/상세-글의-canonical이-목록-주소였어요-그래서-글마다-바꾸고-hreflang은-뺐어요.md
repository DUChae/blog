---
title: "상세 글의 canonical이 목록 주소였어요, 그래서 글마다 바꾸고 hreflang은 뺐어요"
description: "10월 16일에 검색 노출을 점검하다가 공지, 리서치, 아카이브 상세 글이 전부 목록 페이지를 canonical로 가리키는 것을 찾았어요. 상세 글이 몇 개든 canonical은 목록 주소 하나뿐이었어요.\n\n코드에는 이유가 주석으로 남아 있었어요. seo-meta.php가 쿼리스트링 canonical을 지원하지 않아서 목록 경로로 묶는다고요.\n\n> 문제. ..."
date: 2026-11-09T04:04:13.028Z
updatedDate: 2026-11-27T21:12:51.720Z
tags: ["Canonical", "Hreflang", "php", "seo", "다국어"]
draft: false
source: manual
category: "트러블슈팅·회고"
series: "공공 웹사이트 구축기"
seriesOrder: 4
---

10월 16일에 검색 노출을 점검하다가 공지, 리서치, 아카이브 상세 글이 전부 목록 페이지를 canonical로 가리키는 것을 찾았어요. 상세 글이 몇 개든 canonical은 목록 주소 하나뿐이었어요.

코드에는 이유가 주석으로 남아 있었어요. `seo-meta.php`가 쿼리스트링 canonical을 지원하지 않아서 목록 경로로 묶는다고요.

> 문제. 상세 글의 canonical이 목록 주소여서 글마다 고유한 주소가 없었어요.
> 해결. `seo-meta.php`가 `query`를 받게 해서 `post.php?id=` 주소를 canonical로 쓰고, 번역이 있는지 모르는 상세 글에서는 `hreflang`을 뺐어요.
> 결과. 공지 상세 한 건을 변경 전후 파일로 렌더링하면 canonical이 `/notice/?lang=ko`에서 `/notice/post.php?id=12&lang=ko`로 바뀌고 `hreflang` 링크는 3개에서 0개가 돼요(가상 글 id, 도메인 생략).

## 같은 입력으로 앞뒤를 렌더링해 봤어요

`seo-meta.php`는 `$seo` 배열을 받아 메타 태그를 출력하는 파셜이에요. 변경 전 파일과 지금 파일을 꺼내서 공지 상세가 넘기던 값으로 각각 렌더링하고, canonical과 `hreflang` 링크를 읽었어요.

| 호출 | canonical | `hreflang` 링크 | `og:locale:alternate` |
| --- | --- | --- | --- |
| 변경 전, 공지 상세 | `/notice/?lang=ko` | 3개 | 1개 |
| 변경 후, 글 12 | `/notice/post.php?id=12&lang=ko` | 0개 | 0개 |
| 변경 후, 글 13 | `/notice/post.php?id=13&lang=ko` | 0개 | 0개 |

글 제목과 id는 가상 값이고, 로컬 PHP 8.5.4에서 `php -r`로 파일을 `include`해서 쟀어요. 출력된 메타 태그만 비교한 것이고, 검색 결과가 어떻게 달라졌는지는 측정하지 않았어요.

그 커밋은 59파일이라 사이트 이름 통일, 행사 구조화 데이터, 사이트맵 보강도 들어 있어요. 이 글은 canonical과 `hreflang`만 다뤄요. 호출하는 쪽에서 바뀐 부분은 이만큼이에요. 일부만 가져왔어요.

```diff
-        'path' => '/notice/',
+        'path' => '/notice/post.php',
+        'query' => $post ? ['id' => (string) $post['id']] : [],
+        'robots' => $post ? '' : 'noindex,follow',
+        // 단일 언어로만 공개된 글도 있으므로 확인되지 않은 번역 URL은 출력하지 않는다.
+        'alternates' => false,
```

## 번역이 있는지 모르면 hreflang을 쓰지 않아요

변경 전 파셜은 모든 페이지에 한국어, 영어, `x-default` 세 개의 `hreflang`을 달았어요. 일반 페이지는 두 언어가 다 있으니 맞아요.

상세 글은 달라요. 단일 언어로만 공개된 글이 있는데, 작업 당시 로더는 반대 언어 글이 있는지 알려 주지 않았어요. 지금의 `data_loader.php`에서도 그런 값을 찾지 못했어요.

없는 영어 주소를 `hreflang`으로 선언하면 존재하지 않는 페이지를 안내하게 돼요.

그래서 `$seo['alternates']`를 `false`로 주면 `hreflang`과 `og:locale:alternate`를 둘 다 빼도록 했어요. 일반 페이지와 행사 안내는 기본값이 `true`라 그대로 양방향이에요. 번역이 있는 상세 글도 지금은 `hreflang`이 없어요.

## 이 검사를 코드로 남겼어요

같은 커밋에서 `validate_seo.py`를 128줄로 새로 썼어요(지금은 129줄이에요).

외부 패키지 없이 PHP로 렌더링하고 Python 표준 라이브러리로 읽어요.

한국어와 영어 제목, 10개 주소를 두 언어로 본 20개 사례, HTML과 JSON-LD 이스케이프, 사이트맵 30개 주소를 검사하고, 한국어로만 있는 글은 `hreflang`이 없는지도 확인해요.

오늘 실행하니 `PASS: KO/EN titles, 20 URL cases, escaping, JSON-LD and 30 sitemap URLs.`가 나왔어요. 다만 저장소에는 CI가 없어서 병합할 때 자동으로 돌지 않고, 손으로 실행해야 해요.

검증하다가 두 번 틀렸어요. 처음엔 PHP DOM 확장이 로컬에 없어서 실패했고, 표준 `HTMLParser`로 바꿨어요.

로컬 서버로 46개 응답을 확인하는 임시 검사는 언어 전환 링크의 `<a hreflang>`까지 세어서 실패했고, `<head>`의 `<link>`만 보도록 고쳤어요. 이 46개 검사는 저장소에 남기지 않았어요.

## 번역이 있는 글에도 hreflang이 없어요

글마다 고유한 canonical이 생겼고, 비어 있는 상세는 `noindex`가 돼요. 대가로 번역이 있는 글에서도 두 언어를 이어 주는 정보를 주지 못해요.

로더가 반대 언어 글의 유무를 돌려주도록 바꾸면 이 글들에도 `hreflang`을 달 수 있어요. 이번 커밋에서는 로더를 건드리지 않았어요.

---

*이 글은 원래 Velog에 2026-11-09에 올린 글입니다. 원문: [상세 글의 canonical이 목록 주소였어요, 그래서 글마다 바꾸고 hreflang은 뺐어요](https://velog.io/@du-log/상세-글의-canonical이-목록-주소였어요-그래서-글마다-바꾸고-hreflang은-뺐어요)*
