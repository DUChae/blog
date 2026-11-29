---
title: "[JS] Optional"
description: "1. Optional이란?\n\nOptional은 Java 8에서 도입된 클래스입니다. 이는 값이 존재할 수도 있고 존재하지 않을 수도 있는 컨테이너 객체를 나타냅니다."
date: 2024-07-14T05:07:57.717Z
updatedDate: 2026-10-31T04:15:12.101Z
tags: ["JavaScript"]
draft: false
source: manual
category: "프론트엔드"
series: "JavaScript"
seriesOrder: 26
---

## Optional이란?

`Optional`은 Java 8에서 도입된 클래스입니다. 이는 값이 존재할 수도 있고 존재하지 않을 수도 있는 컨테이너 객체를 나타냅니다. `Optional`을 사용하면 null 값을 명시적으로 처리할 수 있고, null 관련 예외를 피할 수 있습니다. `Optional`은 함수형 프로그래밍 스타일을 적용하여 더 간결하고 읽기 쉬운 코드를 작성하는 데 도움을 줍니다.
## Optional의 문법

Optional은 변수 선언 시 타입 뒤에 물음표(`?`)를 붙여서 표현합니다. 예를 들어, 문자열을 담을 수 있는 Optional 변수는 다음과 같이 선언합니다:

```swift
var name: String? // 값이 있을 수도, 없을 수도 있는 문자열
```

만약 값이 반드시 존재해야 하는 경우는 `!`를 사용하여 강제 언래핑할 수 있지만, 이 방법은 nil일 경우 런타임 오류를 발생시킬 수 있으므로 주의가 필요합니다.

## Optional이 필요한 이유

Java에서는 null 값이 자주 사용되며, 이는 NullPointerException을 발생시키는 주요 원인 중 하나입니다. null 값은 의미가 모호하며, null을 사용한 코드가 복잡하고 오류를 일으키기 쉽습니다. `Optional`을 사용하면 이러한 문제를 해결할 수 있습니다:

- **명시적인 null 처리**: null 값 대신 `Optional`을 사용하면 값의 유무를 명확하게 표현할 수 있습니다.
- **함수형 프로그래밍**: `Optional`은 스트림 API와 같은 함수형 프로그래밍 스타일을 지원하여 코드를 더 간결하고 읽기 쉽게 만듭니다.
- **안전한 연산**: `Optional`을 사용하면 null 검사를 수동으로 할 필요가 없어지고, 안전한 메서드를 통해 값의 유무를 처리할 수 있습니다.


- **안전성**: nil 값을 안전하게 처리함으로써 프로그램의 충돌을 방지할 수 있습니다.
- **명확성**: 코드에서 변수가 nil일 수 있음을 명확히 표현하여, 다른 개발자나 자신이 코드를 읽을 때 의도를 분명하게 알 수 있습니다.
- **유연성**: 다양한 상황에서 값의 유무를 유연하게 처리할 수 있습니다.

## Optional이 언제 사용될까?

`Optional`은 주로 메서드의 반환 타입으로 사용됩니다. 이는 메서드가 값을 반환할 수도 있고, 반환하지 않을 수도 있음을 명시적으로 나타냅니다. 다음과 같은 상황에서 `Optional`을 사용할 수 있습니다:

- **데이터베이스 조회**: 데이터베이스에서 값을 조회할 때, 값이 존재하지 않을 경우 null 대신 `Optional`을 반환합니다.
- **설정 값 조회**: 설정 파일이나 환경 변수에서 값을 읽어올 때, 값이 없을 경우를 처리합니다.
- **함수형 프로그래밍**: 스트림 API와 함께 사용할 때, 연산 결과가 없을 경우를 처리합니다.



## Optional의 예시

다음은 `Optional`을 사용하는 몇 가지 예시입니다.

### 예시 1: 데이터베이스 조회

```java
import java.util.Optional;

public class MemberService {
    
    private MemberRepository memberRepository;

    public MemberService(MemberRepository memberRepository) {
        this.memberRepository = memberRepository;
    }

    public Optional<Member> findMemberById(Long id) {
        return memberRepository.findById(id);
    }
    
    public Optional<Member> findMemberByName(String name) {
        return memberRepository.findByName(name);
    }
}
```

위의 코드에서 `findMemberById`와 `findMemberByName` 메서드는 각각 `Optional<Member>`를 반환합니다. 이는 주어진 ID나 이름으로 회원을 찾을 수 없는 경우, null 대신 `Optional.empty()`를 반환합니다.

### 예시 2: 설정 값 조회

```java
import java.util.Optional;

public class ConfigurationService {
    
    private Map<String, String> settings;

    public ConfigurationService(Map<String, String> settings) {
        this.settings = settings;
    }

    public Optional<String> getSetting(String key) {
        return Optional.ofNullable(settings.get(key));
    }
}
```

`ConfigurationService` 클래스의 `getSetting` 메서드는 설정 값이 존재하지 않을 경우 `Optional.empty()`를 반환합니다. 이는 null 값을 직접 반환하는 것보다 더 안전하고 명확합니다.

### 예시 3: 함수형 프로그래밍

```java
import java.util.Optional;

public class OptionalExample {

    public static void main(String[] args) {
        Optional<String> optionalValue = Optional.of("Hello, Optional!");

        optionalValue.ifPresent(value -> System.out.println("Value is present: " + value));

        String result = optionalValue
                .map(String::toUpperCase)
                .orElse("Default Value");

        System.out.println(result);
    }
}
```

위의 예시에서, `Optional`은 값의 존재 여부를 확인하고, 값이 존재하는 경우 특정 연산을 수행합니다. `map` 메서드를 사용하여 값을 변환하고, 값이 없을 경우 기본값을 제공합니다.











## 결론

`Optional`은 Java에서 null을 안전하게 처리하고, 더 명확하고 읽기 쉬운 코드를 작성하는 데 도움을 주는 강력한 도구입니다. `Optional`을 사용하면 null 관련 예외를 피하고, 함수형 프로그래밍 스타일을 적용할 수 있습니다. 이러한 이점을 활용하여 더 안정적이고 유지보수하기 쉬운 코드를 작성해 보세요.

---

*이 글은 원래 Velog에 2024-07-14에 올린 글입니다. 원문: [[JS] Optional](https://velog.io/@du-log/JS-Optional)*
