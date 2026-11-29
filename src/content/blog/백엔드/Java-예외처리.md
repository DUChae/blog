---
title: "[Java] 예외처리"
description: "자바의 예외처리는 프로그램 실행 중 발생할 수 있는 비정상적인 상황을 처리하기 위한 메커니즘입니다. 이는 프로그램의 안정성과 신뢰성을 유지하는 데 매우 중요합니다."
date: 2024-07-14T07:39:12.823Z
updatedDate: 2026-11-26T14:51:06.493Z
tags: ["Java"]
draft: false
source: manual
category: "백엔드"
series: "Java"
seriesOrder: 2
---

자바의 예외처리는 프로그램 실행 중 발생할 수 있는 비정상적인 상황을 처리하기 위한 메커니즘입니다. 이는 프로그램의 안정성과 신뢰성을 유지하는 데 매우 중요합니다. 자바의 예외처리 메커니즘을 자세히 살펴보겠습니다.

### 1. 예외(Exception)의 개념
예외는 프로그램 실행 중에 발생하는 예기치 않은 사건을 의미합니다. 예외가 발생하면 정상적인 프로그램 흐름이 중단되고, 이를 적절히 처리하지 않으면 프로그램이 비정상적으로 종료될 수 있습니다. 예외는 크게 두 가지로 분류할 수 있습니다:
- **Checked 예외**: 컴파일러가 예외 처리를 강제하는 예외로, 반드시 처리하거나 명시적으로 선언해야 합니다.
- **Unchecked 예외**: 컴파일러가 예외 처리를 강제하지 않는 예외로, 런타임에서 발생하는 예외입니다.

### 2. 예외 클래스 계층 구조
자바에서 모든 예외는 `Throwable` 클래스를 상속받습니다. `Throwable` 클래스는 `Error`와 `Exception`이라는 두 가지 주요 서브클래스를 가집니다:
- **Error**: 주로 시스템 레벨의 심각한 문제를 나타내며, 일반적으로 애플리케이션에서 직접 처리하지 않습니다. 예를 들면, `OutOfMemoryError`와 같은 문제입니다.
- **Exception**: 애플리케이션에서 처리할 수 있는 예외를 나타냅니다. 다시 두 가지로 나눌 수 있습니다:
  - **Checked 예외**: `IOException`, `SQLException` 등 컴파일 시 반드시 처리해야 하는 예외입니다.
  - **Unchecked 예외**: `RuntimeException`을 상속받는 예외들로, `NullPointerException`, `ArrayIndexOutOfBoundsException` 등이 있습니다.

### 3. 예외 처리 메커니즘
자바의 예외 처리 메커니즘은 `try`, `catch`, `finally`, `throw`, `throws` 키워드를 사용하여 구현됩니다.

#### 3.1. try 블록
예외가 발생할 가능성이 있는 코드를 `try` 블록에 작성합니다.
```java
try {
    // 예외가 발생할 가능성이 있는 코드
    int result = 10 / 0;
}
```

#### 3.2. catch 블록
`try` 블록에서 예외가 발생하면 해당 예외를 처리하기 위한 `catch` 블록이 실행됩니다.
```java
catch (ArithmeticException e) {
    // 예외 처리 코드
    System.out.println("0으로 나눌 수 없습니다: " + e.getMessage());
}
```

#### 3.3. finally 블록
`finally` 블록은 예외 발생 여부와 상관없이 항상 실행되는 코드를 작성합니다. 주로 자원 해제(파일 닫기, 데이터베이스 연결 해제 등)에 사용됩니다.
```java
finally {
    // 항상 실행되는 코드
    System.out.println("예외 처리 완료");
}
```

#### 3.4. throw 키워드
`throw` 키워드를 사용하여 예외를 명시적으로 발생시킬 수 있습니다.
```java
if (someCondition) {
    throw new CustomException("사용자 정의 예외 발생");
}
```

#### 3.5. throws 키워드
메서드 선언 시 해당 메서드가 어떤 예외를 던질 수 있는지 명시할 때 사용됩니다.
```java
public void riskyMethod() throws CustomException {
    // 메서드 내에서 예외를 던질 수 있음
    if (someCondition) {
        throw new CustomException("문제가 발생했습니다");
    }
}
```

### 4. 다중 catch 블록
하나의 `try` 블록에서 여러 종류의 예외를 처리하기 위해 여러 개의 `catch` 블록을 사용할 수 있습니다.
```java
try {
    // 예외가 발생할 가능성이 있는 코드
    String text = null;
    System.out.println(text.length());
    int number = Integer.parseInt("abc");
} catch (NullPointerException e) {
    System.out.println("널 포인터 예외 발생: " + e.getMessage());
} catch (NumberFormatException e) {
    System.out.println("숫자 형식 예외 발생: " + e.getMessage());
}
```

### 5. 다중 예외 처리 (Java 7 이상)
Java 7부터는 하나의 `catch` 블록에서 여러 예외를 함께 처리할 수 있습니다.
```java
try {
    // 예외가 발생할 가능성이 있는 코드
} catch (NullPointerException | NumberFormatException e) {
    System.out.println("예외 발생: " + e.getMessage());
}
```

### 6. 사용자 정의 예외
프로그램의 특정 상황에 맞는 예외를 정의할 수 있습니다. 사용자 정의 예외는 `Exception` 클래스를 상속받아 작성합니다.
```java
class CustomException extends Exception {
    public CustomException(String message) {
        super(message);
    }
}

public class Main {
    public static void main(String[] args) {
        try {
            throw new CustomException("사용자 정의 예외 발생");
        } catch (CustomException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

### 7. 예외 전파(Exception Propagation)
메서드에서 발생한 예외가 해당 메서드에서 처리되지 않고 호출한 메서드로 전달되는 것을 예외 전파라고 합니다. 예외 전파는 주로 `throws` 키워드를 통해 이루어집니다.
```java
public void methodA() throws IOException {
    methodB();
}

public void methodB() throws IOException {
    throw new IOException("IO 예외 발생");
}
```
위 코드에서 `methodB`에서 발생한 예외가 `methodA`로 전파됩니다.

### 8. try-with-resources (Java 7 이상)
자바 7부터는 `try-with-resources` 구문을 도입하여 자원을 자동으로 닫을 수 있게 되었습니다. 이 구문을 사용하면 `finally` 블록 없이도 자원을 자동으로 해제할 수 있습니다.
```java
try (BufferedReader br = new BufferedReader(new FileReader("file.txt"))) {
    String line;
    while ((line = br.readLine()) != null) {
        System.out.println(line);
    }
} catch (IOException e) {
    System.out.println("파일을 읽는 중 예외 발생: " + e.getMessage());
}
```

### 9. 예외와 로깅
예외를 처리할 때 예외 정보를 로그로 남기는 것이 좋습니다. 이를 통해 나중에 발생한 문제를 추적하고 분석할 수 있습니다.
```java
import java.util.logging.*;

public class Main {
    private static final Logger logger = Logger.getLogger(Main.class.getName());

    public static void main(String[] args) {
        try {
            throw new IOException("IO 예외 발생");
        } catch (IOException e) {
            logger.log(Level.SEVERE, "예외 발생", e);
        }
    }
}
```

### 10. 예외 처리 모범 사례
- **구체적인 예외를 catch 하라**: 너무 일반적인 예외(`Exception`)를 catch하지 말고, 가능한 한 구체적인 예외를 catch 하라.
- **필요한 경우 예외를 다시 던져라**: 예외를 처리할 수 없으면 호출자에게 전달하라.
- **예외 메시지를 이해하기 쉽게 작성하라**: 예외 메시지는 발생한 문제를 명확히 설명해야 한다.
- **자원을 항상 해제하라**: 파일, 네트워크 연결 등 자원을 사용한 후에는 반드시 해제하라. 이를 위해 `try-with-resources` 구문을 사용하라.
- **로그를 활용하라**: 예외 발생 시 예외 정보를 로그로 남겨라. 이를 통해 문제를 추적하고 분석할 수 있다.

이상으로 자바의 예외처리 메커니즘에 대한 자세한 설명을 마칩니다. 예외처리는 프로그램의 신뢰성을 높이고, 예상치 못한 상황에서도 프로그램이 안정적으로 동작할 수 있도록 합니다.

---

*이 글은 원래 Velog에 2024-07-14에 올린 글입니다. 원문: [[Java] 예외처리](https://velog.io/@du-log/Java-예외처리)*
