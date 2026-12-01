---
title: "[Spring Boot] 회원 서비스 개발"
description: "이 코드는 회원 정보를 관리하는 서비스 계층의 MemberService 클래스입니다. 이 클래스는 회원가입, 중복 회원 검증, 전체 회원 조회, 특정 회원 조회 등의 기능을 제공합니다. 각 메서드의 역할과 내부 동작을 이해하기 쉽게 주석과 함께 설명하겠습니다."
date: 2024-07-16T08:04:12.287Z
updatedDate: 2026-11-14T20:50:58.151Z
tags: ["Spring Boot"]
draft: false
source: manual
category: "백엔드"
series: "Spring Boot"
seriesOrder: 3
---

### MemberService 클래스 

이 코드는 회원 정보를 관리하는 서비스 계층의 `MemberService` 클래스입니다. 이 클래스는 회원가입, 중복 회원 검증, 전체 회원 조회, 특정 회원 조회 등의 기능을 제공합니다. 각 메서드의 역할과 내부 동작을 이해하기 쉽게 주석과 함께 설명하겠습니다.

```java
package hello.hello_spring.service;

import hello.hello_spring.domain.Member;
import hello.hello_spring.repository.MemberRepository;
import hello.hello_spring.repository.MemoryMemberRepository;

import java.util.List;
import java.util.Optional;

public class MemberService {
    // MemberRepository의 인스턴스를 생성합니다.
    private final MemberRepository memberRepository = new MemoryMemberRepository();

    // 회원가입 기능
    public Long join(Member member) {
        // 중복 회원 검증
        validateDuplicateMember(member);
        // 회원 정보를 저장합니다.
        memberRepository.save(member);
        // 저장된 회원의 ID를 반환합니다.
        return member.getId();
    }

    // 중복 회원 검증 메서드
    private void validateDuplicateMember(Member member) {
        // 같은 이름이 있는 중복 회원이 존재하면 예외를 발생시킵니다.
        memberRepository.findByName(member.getName())
                .ifPresent(m -> {
                    throw new IllegalStateException("이미 존재하는 회원입니다.");
                });
    }

    // 전체 회원 조회 기능
    public List<Member> findMembers() {
        return memberRepository.findAll();
    }

    // 특정 회원 조회 기능
    public Optional<Member> findOne(Long memberId) {
        return memberRepository.findById(memberId);
    }
}
```

### 클래스 설명

#### 필드

```java
private final MemberRepository memberRepository = new MemoryMemberRepository();
```

- `memberRepository`는 회원 정보를 관리하는 저장소입니다. `MemoryMemberRepository`의 인스턴스를 생성하여 사용합니다. 
- 실제 개발에서는 의존성 주입(Dependency Injection)을 사용하여 `memberRepository`를 주입받는 것이 좋습니다. 이를 통해 테스트 시 Mock 객체로 대체할 수 있습니다.

#### 회원가입 메서드

```java
public Long join(Member member) {
    validateDuplicateMember(member);
    memberRepository.save(member);
    return member.getId();
}
```

- **기능**
  - 새로운 회원을 가입시킵니다.
  - 회원 가입 시 중복 회원을 검증하고, 중복이 없으면 회원 정보를 저장합니다.
  - 저장된 회원의 ID를 반환합니다.
- **주요 단계**
  - `validateDuplicateMember(member)`를 호출하여 중복 회원을 검증합니다.
  - `memberRepository.save(member)`를 호출하여 회원 정보를 저장합니다.
  - `member.getId()`를 반환합니다.

#### 중복 회원 검증 메서드

```java
//        Optional<Member> result = memberRepository.findByName(member.getName());
//
//        result.ifPresent(m -> {
//            throw new IllegalStateException("이미 존재하는 회원입니다.");
//        });
//        이렇게 할 수 있지만 요즘은..
private void validateDuplicateMember(Member member) {
    memberRepository.findByName(member.getName())
            .ifPresent(m -> {
                throw new IllegalStateException("이미 존재하는 회원입니다.");
            });
}
```

- **기능**
  - 회원가입 시 중복된 이름의 회원이 있는지 확인합니다.
  - 중복된 회원이 있으면 `IllegalStateException` 예외를 발생시킵니다.
- **주요 단계**
  - `memberRepository.findByName(member.getName())`를 호출하여 회원 이름으로 검색합니다.
  - 검색 결과가 존재하면(`ifPresent`) 예외를 발생시킵니다.

#### 전체 회원 조회 메서드

```java
public List<Member> findMembers() {
    return memberRepository.findAll();
}
```

- **기능**
  - 저장된 모든 회원 정보를 조회하여 반환합니다.
- **주요 단계**
  - `memberRepository.findAll()`을 호출하여 모든 회원 정보를 리스트로 반환합니다.

#### 특정 회원 조회 메서드

```java
public Optional<Member> findOne(Long memberId) {
    return memberRepository.findById(memberId);
}
```

- **기능**
  - 주어진 ID를 가진 특정 회원 정보를 조회하여 반환합니다.
- **주요 단계**
  - `memberRepository.findById(memberId)`를 호출하여 특정 회원 정보를 `Optional`로 반환합니다.

### 의존성 주입을 통한 개선 예시

이 예시에서는 의존성 주입을 통해 `MemberRepository`를 주입받도록 개선된 버전을 소개합니다. 이를 통해 테스트 시 Mock 객체로 대체할 수 있으며, 코드의 유연성과 확장성이 향상됩니다.

#### 개선된 MemberService 클래스

```java
public class MemberService {
    private final MemberRepository memberRepository;

    // 생성자를 통해 MemberRepository를 주입받습니다.
    public MemberService(MemberRepository memberRepository) {
        this.memberRepository = memberRepository;
    }

    public Long join(Member member) {
        validateDuplicateMember(member);
        memberRepository.save(member);
        return member.getId();
    }

    private void validateDuplicateMember(Member member) {
        memberRepository.findByName(member.getName())
                .ifPresent(m -> {
                    throw new IllegalStateException("이미 존재하는 회원입니다.");
                });
    }

    public List<Member> findMembers() {
        return memberRepository.findAll();
    }

    public Optional<Member> findOne(Long memberId) {
        return memberRepository.findById(memberId);
    }
}
```

- **개선된 부분**
  - 생성자를 통해 `MemberRepository`를 주입받도록 변경되었습니다.
  - 이를 통해 의존성을 외부에서 주입받아 테스트 시 Mock 객체로 대체할 수 있습니다.
  - 실제 서비스에서는 Spring 프레임워크의 `@Autowired` 어노테이션을 사용하여 의존성을 주입받을 수 있습니다.

```java
@Autowired
public MemberService(MemberRepository memberRepository) {
    this.memberRepository = memberRepository;
}
```

### 결론

이번 포스팅에서는 `MemberService` 클래스의 주요 기능을 자세히 살펴보고, 각 메서드의 역할과 내부 동작을 설명했습니다. 또한 의존성 주입을 통해 코드를 개선하는 방법도 소개했습니다. 이를 통해 서비스 계층의 기능을 보다 명확하게 이해하고, 유연한 설계를 통해 테스트 가능한 코드를 작성할 수 있습니다.

---

*이 글은 원래 Velog에 2024-07-16에 올린 글입니다. 원문: [[Spring Boot] 회원 서비스 개발](https://velog.io/@du-log/Spring-Boot-회원-서비스-개발)*
