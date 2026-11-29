---
title: "[Next.js] 정적인 자원 사용하기 - public"
description: "Next.js에서 이미지와 같은 정적인 컨텐츠를 사용하려면 어떻게 할까요?public이라는 폴더에 이미지와 같은 파일을 위치시키면 됩니다.Welcome페이지에 갖고오고 싶으면 img태그를 사용하면 됩니다."
date: 2024-07-08T05:59:16.198Z
updatedDate: 2026-01-27T22:16:13.911Z
tags: ["next.js"]
draft: false
source: manual
category: "프론트엔드"
series: "Next.js"
seriesOrder: 7
---

Next.js에서 이미지와 같은 정적인 컨텐츠를 사용하려면 어떻게 할까요?

public이라는 폴더에 이미지와 같은 파일을 위치시키면 됩니다.

Welcome페이지에 갖고오고 싶으면 img태그를 사용하면 됩니다.

```javascript
import Image from "next/image";

export default function Home() {
  return (
    <>
      <h2>Welcome</h2>
      Hello,WEB!
			<img src="/hello.png"></img>
    </>
  );
}
```

---

*이 글은 원래 Velog에 2024-07-08에 올린 글입니다. 원문: [[Next.js] 정적인 자원 사용하기 - public](https://velog.io/@du-log/Next.js-정적인-자원-사용하기-public)*
