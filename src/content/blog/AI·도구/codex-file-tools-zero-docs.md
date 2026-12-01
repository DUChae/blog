---
title: "Codex가 \"파일을 읽을 도구가 없다\"며 문서를 0개 만든 이유"
description: "초안 만들기 버튼을 눌렀는데 결과가 비어 있었어요. 같은 날 세 번 돌렸고, 세 번 모두 Codex는 \"지침과 기존 문서를 읽을 로컬 파일 도구가 없어 초안을 작성하지 못했다\"는 말을 남기고 끝났어요. 이틀 전에는 같은 엔진으로 다른 프로젝트의 문서가 만들어졌어요."
date: 2026-11-27T02:17:44.400Z
updatedDate: 2026-11-28T23:38:58.324Z
tags: ["Claude Code", "Codex", "트러블슈팅", "프롬프트 엔지니어링"]
draft: false
source: manual
category: "AI·도구"
series: "AI 문서 생성기 구축기"
seriesOrder: 9
---

초안 만들기 버튼을 눌렀는데 결과가 비어 있었어요. 같은 날 세 번 돌렸고, 세 번 모두 Codex는 "지침과 기존 문서를 읽을 로컬 파일 도구가 없어 초안을 작성하지 못했다"는 말을 남기고 끝났어요. 이틀 전에는 같은 엔진으로 다른 프로젝트의 문서가 만들어졌어요.

> 문제: Codex로 초안을 만들면 파일 0개로 끝났어요. 이틀 전에는 됐어요.
> 원인: 지시문이 "셸 말고 파일 도구로 읽어라"라고 했는데, Codex에는 셸밖에 없어요.
> 해결: 읽기 규칙을 엔진마다 다르게 채우게 바꿨어요. Codex는 읽기 전용 셸 명령으로 읽어요.

## 세 번 돌려서 세 번 0개

이 앱은 결정 보드에 적은 내용을 AI CLI에 넘겨서 `AGENTS.md`, `docs/*.md` 같은 문서 초안을 만들어요. 엔진은 Claude Code, Codex CLI, Antigravity CLI 중에서 고르고, 작업마다 진행 기록을 `job.json`으로 남겨요.

실패한 세 작업의 기록은 모양이 같았어요. 첫 작업은 `git rev-parse --show-toplevel`을 세 번 실행하고 멈췄어요. 나머지 둘은 명령을 하나도 실행하지 않았어요. 마지막 메시지는 모두 "파일 도구가 없다"였어요.

```text
실행 /bin/bash -c 'git rev-parse --show-toplevel'
실행 /bin/bash -c 'git rev-parse --show-toplevel'
실행 /bin/bash -c 'git rev-parse --show-toplevel'
생성한 파일은 0개이며 ... 지정된 지침과 템플릿을 읽을 로컬 파일 도구가 없었고 ...
```

이 기록은 실제 진행 기록을 줄인 거예요. 앱은 "초안 파일이 만들어지지 않았습니다"로 작업을 실패 처리했어요.

## 범인은 한 달 넘게 있던 문장이었어요

처음엔 그사이 바뀐 것을 의심했어요. Codex CLI 설치 날짜와 설정 파일 수정 날짜를 봤는데, 둘 다 성공한 날보다 앞이었어요. 그래서 이틀 전의 성공 기록을 열어 비교했어요.

```text
실행 'git -C <지침 저장소> show HEAD:SKILL.md HEAD:references/template-structure.md ...'
실행 'git -C <지침 저장소> ls-files templates examples'
실행 'git diff --no-index --no-ext-diff --no-textconv /dev/null <대상 폴더>/plan.md'
```

성공한 날의 Codex는 `cat` 대신 `git show`로 지침 파일을 읽었어요. git 저장소가 아닌 대상 폴더의 `plan.md`는 `git diff --no-index /dev/null 파일`로 읽었어요. 빈 파일과 비교하면 파일 전체가 추가된 줄로 나오거든요.

왜 이렇게 돌아갔는지는 지시문에 있었어요. 생성 지시문(`app/prompts/generate.md`)의 이 문장이요.

```text
명령은 git log, git status, git ls-files, git branch, git rev-parse 같은 조회만 쓴다.
파일 목록, 찾기, 검색, 읽기는 셸 명령(ls, find, cat, grep) 대신 파일 도구로 한다.
```

이 문장은 Claude Code 엔진에 맞춘 거예요. 앱은 Claude Code를 `--allowedTools Read Glob Grep "Bash(git log:*)" ...`로 실행해요. Claude Code에는 파일 도구가 있고, 셸은 git 조회만 허용돼요. 그래서 "셸 대신 파일 도구"가 맞는 안내였어요.

Codex는 사정이 달라요. 앱은 Codex를 `--sandbox workspace-write`로 실행하고, Codex는 파일을 셸 명령으로 읽어요. 따로 된 파일 읽기 도구가 없어요. 지시문을 지키려면 git 명령만으로 읽어야 해요. 이틀 전에는 Codex가 `git show`라는 우회로를 찾았고, 이번에는 찾지 못했어요. 이번 대상 폴더도 git 저장소가 아니었어요.

이 문장은 10월 21일 커밋부터 있었어요. 그동안 된 건 Codex가 우회로를 찾아 준 덕분이었어요.

## 읽기 규칙을 엔진마다 다르게 채우기

선택지는 둘이었어요. 하나는 문장을 모든 엔진에 공통으로 느슨하게 바꾸는 거예요. 그런데 Claude Code는 허용 목록에 없는 `cat`을 쓰면 권한 거절로 작업이 끝날 수 있어요. 지시문에 "허용되지 않은 명령을 쓰면 작업이 그 자리에서 끝날 수 있다"고 적어 둔 이유예요.

그래서 지시문의 그 줄을 자리표시 `{{READ_RULE}}`로 바꾸고, 작업을 시작할 때 엔진에 맞는 문장을 넣게 했어요. 아래는 실제 코드를 줄인 거예요.

```diff
 // app/prompts/generate.md
-   - 명령은 git log ... 같은 조회만 쓴다. 파일 ... 읽기는 셸 명령 대신 파일 도구로 한다.
+   - {{READ_RULE}}

 // app/server/jobs.ts
+    // Codex는 파일 도구 없이 셸만 있다.
+    READ_RULE: engine === "codex"
+      ? "파일 ... 읽기는 읽기 전용 셸 명령(ls, find, rg, grep, cat, head, sed -n)과 git 조회로 한다. 대상 프로젝트 폴더와 지침 폴더의 파일을 만들거나 고치거나 지우는 명령은 쓰지 않는다."
+      : "명령은 git log ... 같은 조회만 쓴다. 파일 ... 읽기는 셸 명령 대신 파일 도구로 한다. ...",
```

자리표시를 채우는 함수는 빠진 키가 있으면 생성을 멈춰요. 8편에서 만든 템플릿 계약 테스트가 이 함수를 검사하고 있어서, 테스트의 키 목록에 `READ_RULE`도 추가했어요.

포기한 것도 있어요. Codex의 "고치지 않는다"는 권한이 아니라 지시문으로만 걸려 있어요. 앱 설정상 Codex 샌드박스는 작업 폴더에만 쓰게 하지만, 읽기는 막지 않아요. 비밀 파일을 열지 말라는 규칙도 Codex에서는 지시문뿐이에요. 이건 이번 수정 전부터 그랬고, 코드 주석에도 적혀 있어요.

## 확인한 것과 아직 못 한 것

앱과 같은 샌드박스 옵션(`codex exec --sandbox workspace-write --skip-git-repo-check --ephemeral`)으로 짧은 지시를 돌려 봤어요. Codex는 `head -n 1`로 지침 폴더의 `SKILL.md` 첫 줄을 읽고, `ls -A`로 대상 폴더 목록을 읽었어요. 셸로 읽는 데는 문제가 없었어요.

전체 테스트와 타입 검사도 통과했어요. 하지만 수정한 앱으로 초안 생성을 처음부터 다시 돌려 보지는 못했어요. 실행 중인 서버를 다시 띄워야 해서 아직 확인하지 못했어요. 수정은 별도 브랜치에 올렸고, 아직 머지하지 않았어요.

이번 일로 남은 건 하나예요. 지시문의 "도구" 이야기는 엔진마다 뜻이 달라요. 엔진을 추가하면 그 엔진이 실제로 가진 도구부터 확인해야 해요.

---

*이 글은 원래 Velog에 2026-11-27에 올린 글입니다. 원문: [Codex가 "파일을 읽을 도구가 없다"며 문서를 0개 만든 이유](https://velog.io/@du-log/codex-file-tools-zero-docs)*
