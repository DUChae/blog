---
title: "[Java] ArrayList"
description: "Java에서 ArrayList는 동적 배열을 제공하는 클래스입니다. 이는 Java Collections Framework의 일부로, 많은 데이터를 다룰 때 매우 유용한 데이터 구조입니다. 이번 포스팅에서는 ArrayList에 대해 전문적이고 자세하게 설명하겠습니다."
date: 2024-07-14T05:54:11.938Z
updatedDate: 2026-11-26T11:21:08.229Z
tags: ["Java"]
draft: false
source: manual
category: "백엔드"
series: "Java"
seriesOrder: 1
---

# Java의 ArrayList

Java에서 `ArrayList`는 동적 배열을 제공하는 클래스입니다. 이는 Java Collections Framework의 일부로, 많은 데이터를 다룰 때 매우 유용한 데이터 구조입니다. 이번 포스팅에서는 `ArrayList`에 대해 전문적이고 자세하게 설명하겠습니다.

## ArrayList란?

`ArrayList`는 동적 크기를 가지는 배열입니다. Java의 기본 배열은 고정 크기를 가지며, 한 번 생성되면 크기를 변경할 수 없습니다. 반면, `ArrayList`는 요소의 추가 및 제거에 따라 크기가 자동으로 조정됩니다. 이는 더 유연한 데이터 구조를 제공합니다.

## ArrayList의 특징

- **동적 크기 조정**: 요소가 추가되면 자동으로 크기가 증가하고, 요소가 제거되면 크기가 줄어듭니다.
- **빠른 접근**: 인덱스를 이용한 요소 접근이 상수 시간(`O(1)`)에 가능합니다.
- **유연한 데이터 관리**: 요소의 추가, 제거가 간편합니다.
- **내부 배열 사용**: `ArrayList`는 내부적으로 배열을 사용하여 데이터를 저장합니다. 초기 용량이 초과되면, 새로운 배열을 생성하여 기존 데이터를 복사합니다.

## ArrayList의 사용법

### 1. ArrayList의 선언 및 초기화

`ArrayList`를 사용하려면 `java.util` 패키지를 임포트해야 합니다.

```java
import java.util.ArrayList;

public class Main {
    public static void main(String[] args) {
        // 기본 생성자 사용
        ArrayList<String> list = new ArrayList<>();

        // 초기 용량 설정
        ArrayList<Integer> numbers = new ArrayList<>(10);

        // 다른 컬렉션으로 초기화
        ArrayList<String> names = new ArrayList<>(Arrays.asList("Alice", "Bob", "Charlie"));
    }
}
```

### 2. 요소 추가

`ArrayList`에 요소를 추가하는 방법은 다양합니다. `add` 메서드를 사용하면 리스트의 끝에 요소가 추가됩니다.

```java
list.add("John");
list.add("Doe");

// 특정 위치에 요소 추가
list.add(1, "Jane");
```

### 3. 요소 접근

`get` 메서드를 사용하여 특정 인덱스의 요소를 가져올 수 있습니다.

```java
String firstElement = list.get(0); // "John"
String secondElement = list.get(1); // "Jane"
```

### 4. 요소 수정

`set` 메서드를 사용하여 특정 인덱스의 요소를 수정할 수 있습니다.

```java
list.set(1, "Doe");
```

### 5. 요소 제거

`remove` 메서드를 사용하여 특정 인덱스 또는 특정 요소를 제거할 수 있습니다.

```java
list.remove(0); // 첫 번째 요소 제거
list.remove("Doe"); // "Doe" 요소 제거
```

### 6. 크기 및 빈도 확인

`size` 메서드를 사용하여 `ArrayList`의 크기를 확인할 수 있습니다.

```java
int size = list.size(); // 리스트의 크기 반환
```

`isEmpty` 메서드는 리스트가 비어있는지 여부를 확인합니다.

```java
boolean isEmpty = list.isEmpty(); // 비어있으면 true 반환
```

### 7. 요소 포함 여부 확인

`contains` 메서드를 사용하여 리스트에 특정 요소가 포함되어 있는지 확인할 수 있습니다.

```java
boolean containsJohn = list.contains("John"); // "John"이 포함되어 있으면 true 반환
```

### 8. 리스트 순회

`ArrayList`의 요소를 순회하는 방법은 여러 가지가 있습니다.

#### for-each 루프 사용

```java
for (String name : list) {
    System.out.println(name);
}
```

#### 인덱스를 이용한 for 루프 사용

```java
for (int i = 0; i < list.size(); i++) {
    System.out.println(list.get(i));
}
```

#### Iterator 사용

```java
Iterator<String> iterator = list.iterator();
while (iterator.hasNext()) {
    String name = iterator.next();
    System.out.println(name);
}
```

## ArrayList의 내부 동작 원리

`ArrayList`는 내부적으로 배열을 사용하여 데이터를 저장합니다. 초기 용량이 초과되면, 새로운 배열을 생성하여 기존 데이터를 복사합니다. 이 과정에서 배열의 크기는 일반적으로 50%씩 증가합니다.

### 1. 배열의 크기 조정

배열의 크기 조정은 비용이 많이 드는 작업이므로, `ArrayList`를 생성할 때 예상 용량을 설정하는 것이 좋습니다.

```java
ArrayList<Integer> numbers = new ArrayList<>(100); // 초기 용량을 100으로 설정
```

### 2. 자동 증가

요소를 추가할 때 내부 배열의 용량이 부족하면, `ArrayList`는 새로운 배열을 생성하여 기존 데이터를 복사합니다.

```java
public boolean add(E e) {
    ensureCapacity(size + 1); // 용량이 충분한지 확인하고, 부족하면 증가
    elementData[size++] = e;
    return true;
}
```

### 3. ensureCapacity 메서드

`ensureCapacity` 메서드는 필요한 경우 배열의 크기를 조정합니다.

```java
private void ensureCapacity(int minCapacity) {
    if (minCapacity - elementData.length > 0) {
        grow(minCapacity);
    }
}

private void grow(int minCapacity) {
    int oldCapacity = elementData.length;
    int newCapacity = oldCapacity + (oldCapacity >> 1); // 용량을 50% 증가
    if (newCapacity - minCapacity < 0)
        newCapacity = minCapacity;
    if (newCapacity - MAX_ARRAY_SIZE > 0)
        newCapacity = hugeCapacity(minCapacity);
    elementData = Arrays.copyOf(elementData, newCapacity);
}
```

## ArrayList의 성능 분석

### 시간 복잡도

- **요소 접근 (`get`, `set`)**: 상수 시간 (`O(1)`)
- **요소 추가 (`add`)**: 평균적으로 상수 시간 (`O(1)`), 그러나 배열의 크기가 조정될 때는 선형 시간 (`O(n)`)
- **요소 제거 (`remove`)**: 최악의 경우 선형 시간 (`O(n)`)

### 공간 복잡도

`ArrayList`는 내부적으로 사용되지 않는 배열 공간을 유지할 수 있으므로, 메모리 사용량이 비효율적일 수 있습니다. 초기 용량을 적절히 설정하고, 필요하지 않은 요소를 제거하여 메모리를 효율적으로 관리할 수 있습니다.

## ArrayList의 장단점

### 장점

- **동적 크기 조정**: 배열 크기를 신경 쓸 필요 없이, 요소를 자유롭게 추가 및 제거할 수 있습니다.
- **빠른 요소 접근**: 인덱스를 사용한 요소 접근이 매우 빠릅니다.
- **유연성**: 다양한 메서드를 제공하여 데이터를 효율적으로 관리할 수 있습니다.

### 단점

- **성능 저하**: 배열의 크기가 조정될 때 성능이 저하될 수 있습니다.
- **메모리 사용량**: 내부 배열의 크기가 실제 요소보다 클 수 있어 메모리 사용량이 비효율적일 수 있습니다.
- **중간 삽입 및 삭제 성능**: 중간에 요소를 삽입하거나 삭제할 때는 모든 후속 요소를 이동해야 하므로 성능이 떨어질 수 있습니다.

## ArrayList와 LinkedList 비교

Java Collections Framework에는 `ArrayList`와 유사한 또 다른 클래스인 `LinkedList`가 있습니다. 두 클래스는 각기 다른 용도와 성능 특성을 가지고 있습니다.

### ArrayList

- **빠른 요소 접근**: 인덱스를 사용한 요소 접근이 빠릅니다 (`O(1)`).
- **느린 요소 삽입/삭제**: 중간에 요소를 삽입하거나 삭제할 때는 모든 후속 요소를 이동해야 하므로 성능이 떨어집니다 (`O(n)`).

### LinkedList

- **빠른 요소 삽입/삭제**: 리스트의 앞뒤에서 요소를 삽입하거나 삭제할 때는 매우 빠릅니다 (`O(1)`).
- **느린 요소 접근**: 인덱스를 사용한 요소 접근이 느립니다 (`O(n)`).

## ArrayList 활용 예제


### 예제 1: 학생 명단 관리

이 예제에서는 학생 명단을 관리하는 프로그램을 작성해 보겠습니다. 학생을 추가하고, 명단을 출력하고, 특정 학생의 정보를 수정하고, 학생을 제거하는 기능을 포함합니다.

```java
import java.util.ArrayList;

public class StudentList {
    public static void main(String[] args) {
        ArrayList<String> students = new ArrayList<>();
        
        // 학생 추가
        students.add("Alice");
        students.add("Bob");
        students.add("Charlie");

        // 학생 명단 출력
        System.out.println("학생 명단:");
        for (String student : students) {
            System.out.println(student);
        }
        
        // 특정 학생 정보 수정
        students.set(1, "Bob Jr.");
        
        // 수정된 학생 명단 출력
        System.out.println("\n수정된 학생 명단:");
        for (String student : students) {
            System.out.println(student);
        }
        
        // 특정 학생 제거
        students.remove("Charlie");

        // 최종 학생 명단 출력
        System.out.println("\n최종 학생 명단:");
        for (String student : students) {
            System.out.println(student);
        }
    }
}
```

### 예제 2: 숫자 리스트 관리

이 예제에서는 숫자를 관리하는 프로그램을 작성해 보겠습니다. 숫자를 추가하고, 리스트를 출력하고, 특정 숫자를 제거하고, 리스트의 합계를 계산하는 기능을 포함합니다.

```java
import java.util.ArrayList;

public class NumberList {
    public static void main(String[] args) {
        ArrayList<Integer> numbers = new ArrayList<>();
        
        // 숫자 추가
        numbers.add(10);
        numbers.add(20);
        numbers.add(30);
        numbers.add(40);
        numbers.add(50);

        // 숫자 리스트 출력
        System.out.println("숫자 리스트:");
        for (int number : numbers) {
            System.out.println(number);
        }
        
        // 특정 숫자 제거
        numbers.remove(Integer.valueOf(30));

        // 숫자 리스트 출력
        System.out.println("\n30 제거 후 숫자 리스트:");
        for (int number : numbers) {
            System.out.println(number);
        }
        
        // 리스트의 합계 계산
        int sum = 0;
        for (int number : numbers) {
            sum += number;
        }

        // 합계 출력
        System.out.println("\n숫자 리스트의 합계: " + sum);
    }
}
```

### 예제 3: 책 목록 관리

이 예제에서는 책 목록을 관리하는 프로그램을 작성해 보겠습니다. 책을 추가하고, 목록을 출력하고, 특정 책을 제거하고, 책 제목을 검색하는 기능을 포함합니다.

```java
import java.util.ArrayList;

public class BookList {
    public static void main(String[] args) {
        ArrayList<String> books = new ArrayList<>();
        
        // 책 추가
        books.add("The Catcher in the Rye");
        books.add("To Kill a Mockingbird");
        books.add("1984");
        books.add("Pride and Prejudice");
        books.add("The Great Gatsby");

        // 책 목록 출력
        System.out.println("책 목록:");
        for (String book : books) {
            System.out.println(book);
        }
        
        // 특정 책 제거
        books.remove("1984");

        // 책 목록 출력
        System.out.println("\n'1984' 제거 후 책 목록:");
        for (String book : books) {
            System.out.println(book);
        }
        
        // 책 제목 검색
        String searchTitle = "The Great Gatsby";
        if (books.contains(searchTitle)) {
            System.out.println("\n'" + searchTitle + "' 책이 목록에 있습니다.");
        } else {
            System.out.println("\n'" + searchTitle + "' 책이 목록에 없습니다.");
        }
    }
}
```

### 예제 4: 사용자 입력을 통한 동적 리스트 관리

이 예제에서는 사용자가 입력한 데이터를 `ArrayList`에 저장하고, 이를 동적으로 관리하는 프로그램을 작성해 보겠습니다.

```java
import java.util.ArrayList;
import java.util.Scanner;

public class DynamicList {
    public static void main(String[] args) {
        ArrayList<String> items = new ArrayList<>();
        Scanner scanner = new Scanner(System.in);

        // 사용자에게 입력 요청
        System.out.println("아이템을 입력하세요 (종료하려면 'exit' 입력):");
        while (true) {
            String input = scanner.nextLine();
            if (input.equals("exit")) {
                break;
            }
            items.add(input);
        }

        // 입력된 아이템 출력
        System.out.println("\n입력된 아이템 목록:");
        for (String item : items) {
            System.out.println(item);
        }

        // 아이템 제거
        System.out.println("\n제거할 아이템을 입력하세요:");
        String removeItem = scanner.nextLine();
        if (items.remove(removeItem)) {
            System.out.println(removeItem + "이(가) 목록에서 제거되었습니다.");
        } else {
            System.out.println(removeItem + "이(가) 목록에 없습니다.");
        }

        // 최종 아이템 목록 출력
        System.out.println("\n최종 아이템 목록:");
        for (String item : items) {
            System.out.println(item);
        }

        scanner.close();
    }
}
```

### 예제 5: 객체 리스트 관리

이 예제에서는 `ArrayList`를 사용하여 사용자 정의 객체를 관리하는 프로그램을 작성해 보겠습니다. `Person` 클래스를 정의하고, 이를 `ArrayList`에 저장하고 관리합니다.

```java
import java.util.ArrayList;

class Person {
    private String name;
    private int age;

    public Person(String name, int age) {
        this.name = name;
        this.age = age;
    }

    public String getName() {
        return name;
    }

    public int getAge() {
        return age;
    }

    @Override
    public String toString() {
        return "Name: " + name + ", Age: " + age;
    }
}

public class PersonList {
    public static void main(String[] args) {
        ArrayList<Person> people = new ArrayList<>();
        
        // 객체 추가
        people.add(new Person("Alice", 30));
        people.add(new Person("Bob", 25));
        people.add(new Person("Charlie", 35));

        // 객체 리스트 출력
        System.out.println("사람 목록:");
        for (Person person : people) {
            System.out.println(person);
        }
        
        // 특정 객체 제거
        people.remove(1);

        // 객체 리스트 출력
        System.out.println("\n두 번째 사람 제거 후 목록:");
        for (Person person : people) {
            System.out.println(person);
        }
    }
}
```

이 예제들에서는 `ArrayList`의 다양한 기능을 활용하여 데이터를 관리하는 방법을 보여줍니다. 각 예제는 실제 애플리케이션 개발 시 유용하게 사용할 수 있는 패턴을 포함하고 있으며, 이를 통해 `ArrayList`의 사용법과 유연성을 이해할 수 있습니다.

---

*이 글은 원래 Velog에 2024-07-14에 올린 글입니다. 원문: [[Java] ArrayList](https://velog.io/@du-log/Java-ArrayList)*
