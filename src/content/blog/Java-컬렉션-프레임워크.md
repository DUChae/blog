---
title: "[Java] 컬렉션 프레임워크"
description: "자바의 컬렉션 프레임워크는 데이터를 저장하고 조작하는 다양한 자료 구조를 제공하는 강력한 라이브러리입니다."
date: 2024-07-16T00:43:45.095Z
updatedDate: 2026-11-14T10:56:13.998Z
tags: ["Java"]
draft: false
source: manual
category: "백엔드"
series: "Java"
seriesOrder: 3
---

자바의 컬렉션 프레임워크는 데이터를 저장하고 조작하는 다양한 자료 구조를 제공하는 강력한 라이브러리입니다. 이 프레임워크를 통해 데이터를 효율적으로 관리하고, 필요한 자료 구조를 손쉽게 사용할 수 있습니다. 이제 자바 컬렉션 프레임워크의 주요 구성 요소와 사용법에 대해 자세히 알아보겠습니다.

### 1. 컬렉션 프레임워크란?

컬렉션 프레임워크는 객체 그룹을 다루기 위한 표준화된 아키텍처를 제공합니다. 주요 인터페이스는 `Collection`, `List`, `Set`, `Queue`, 그리고 `Map`이 있으며, 각 인터페이스는 특정 자료 구조를 구현합니다.

### 2. 주요 인터페이스

#### 2.1. Collection 인터페이스
- `Collection`은 가장 상위의 인터페이스로, 다른 컬렉션 인터페이스의 부모 인터페이스입니다. 기본적인 컬렉션 기능을 정의합니다.

#### 2.2. List 인터페이스
- `List`는 순서가 있는 요소의 집합입니다. 요소들은 인덱스를 통해 접근할 수 있습니다. 중복 요소를 허용합니다.
  - **주요 구현 클래스**: `ArrayList`, `LinkedList`, `Vector`, `Stack`

#### 2.3. Set 인터페이스
- `Set`은 중복 요소를 허용하지 않는 집합입니다. 순서가 없습니다.
  - **주요 구현 클래스**: `HashSet`, `LinkedHashSet`, `TreeSet`

#### 2.4. Queue 인터페이스
- `Queue`는 요소를 삽입하고 꺼내는 방법을 정의합니다. 주로 FIFO(First In First Out) 방식으로 동작합니다.
  - **주요 구현 클래스**: `LinkedList`, `PriorityQueue`

#### 2.5. Map 인터페이스
- `Map`은 키와 값의 쌍으로 구성된 요소를 저장합니다. 키는 중복될 수 없지만, 값은 중복될 수 있습니다.
  - **주요 구현 클래스**: `HashMap`, `LinkedHashMap`, `TreeMap`, `Hashtable`

### 3. 주요 구현 클래스

#### 3.1. ArrayList
- 동적 배열을 사용하여 요소를 저장합니다. 크기를 조절할 수 있으며, 인덱스를 통한 빠른 접근이 가능합니다.
  ```java
  List<String> arrayList = new ArrayList<>();
  arrayList.add("Apple");
  arrayList.add("Banana");
  System.out.println(arrayList.get(0)); // Apple
  ```

#### 3.2. LinkedList
- 이중 연결 리스트를 사용하여 요소를 저장합니다. 요소의 삽입과 삭제가 빠릅니다.
  ```java
  List<String> linkedList = new LinkedList<>();
  linkedList.add("Apple");
  linkedList.add("Banana");
  System.out.println(linkedList.get(1)); // Banana
  ```

#### 3.3. HashSet
- 해시 테이블을 사용하여 요소를 저장합니다. 중복 요소를 허용하지 않으며, 순서가 없습니다.
  ```java
  Set<String> hashSet = new HashSet<>();
  hashSet.add("Apple");
  hashSet.add("Banana");
  hashSet.add("Apple"); // 중복 요소는 추가되지 않음
  System.out.println(hashSet.size()); // 2
  ```

#### 3.4. LinkedHashSet
- 해시 테이블과 이중 연결 리스트를 사용하여 요소를 저장합니다. 요소의 삽입 순서를 유지합니다.
  ```java
  Set<String> linkedHashSet = new LinkedHashSet<>();
  linkedHashSet.add("Apple");
  linkedHashSet.add("Banana");
  linkedHashSet.add("Apple"); // 중복 요소는 추가되지 않음
  System.out.println(linkedHashSet); // [Apple, Banana]
  ```

#### 3.5. TreeSet
- 이진 검색 트리를 사용하여 요소를 저장합니다. 요소가 정렬된 순서로 저장됩니다.
  ```java
  Set<String> treeSet = new TreeSet<>();
  treeSet.add("Banana");
  treeSet.add("Apple");
  System.out.println(treeSet); // [Apple, Banana]
  ```

#### 3.6. PriorityQueue
- 우선순위 큐를 구현합니다. 요소는 자연 순서 또는 지정된 비교자에 따라 정렬됩니다.
  ```java
  Queue<Integer> priorityQueue = new PriorityQueue<>();
  priorityQueue.add(5);
  priorityQueue.add(1);
  priorityQueue.add(3);
  System.out.println(priorityQueue.poll()); // 1
  ```

#### 3.7. HashMap
- 해시 테이블을 사용하여 키-값 쌍을 저장합니다. 키는 중복될 수 없으며, 순서가 없습니다.
  ```java
  Map<String, Integer> hashMap = new HashMap<>();
  hashMap.put("Apple", 1);
  hashMap.put("Banana", 2);
  System.out.println(hashMap.get("Apple")); // 1
  ```

#### 3.8. LinkedHashMap
- 해시 테이블과 이중 연결 리스트를 사용하여 키-값 쌍을 저장합니다. 삽입 순서를 유지합니다.
  ```java
  Map<String, Integer> linkedHashMap = new LinkedHashMap<>();
  linkedHashMap.put("Apple", 1);
  linkedHashMap.put("Banana", 2);
  System.out.println(linkedHashMap); // {Apple=1, Banana=2}
  ```

#### 3.9. TreeMap
- 이진 검색 트리를 사용하여 키-값 쌍을 저장합니다. 키가 정렬된 순서로 저장됩니다.
  ```java
  Map<String, Integer> treeMap = new TreeMap<>();
  treeMap.put("Banana", 2);
  treeMap.put("Apple", 1);
  System.out.println(treeMap); // {Apple=1, Banana=2}
  ```

### 4. 주요 메서드

#### 4.1. Collection 인터페이스의 메서드
- `add(E e)`: 컬렉션에 요소를 추가합니다.
- `remove(Object o)`: 컬렉션에서 지정된 요소를 제거합니다.
- `size()`: 컬렉션의 요소 수를 반환합니다.
- `contains(Object o)`: 컬렉션에 지정된 요소가 포함되어 있는지 확인합니다.
- `iterator()`: 컬렉션의 요소를 반복할 수 있는 `Iterator`를 반환합니다.

#### 4.2. List 인터페이스의 메서드
- `get(int index)`: 지정된 위치의 요소를 반환합니다.
- `add(int index, E element)`: 지정된 위치에 요소를 삽입합니다.
- `remove(int index)`: 지정된 위치의 요소를 제거합니다.
- `indexOf(Object o)`: 지정된 요소의 첫 번째 발생 위치를 반환합니다.

#### 4.3. Set 인터페이스의 메서드
- `add(E e)`: 중복되지 않는 경우에만 요소를 추가합니다.
- `remove(Object o)`: 지정된 요소를 제거합니다.
- `size()`: 집합의 요소 수를 반환합니다.

#### 4.4. Queue 인터페이스의 메서드
- `offer(E e)`: 큐에 요소를 추가합니다.
- `poll()`: 큐의 머리 요소를 제거하고 반환합니다.
- `peek()`: 큐의 머리 요소를 반환하지만 제거하지는 않습니다.

#### 4.5. Map 인터페이스의 메서드
- `put(K key, V value)`: 지정된 키와 값을 매핑합니다.
- `get(Object key)`: 지정된 키에 대한 값을 반환합니다.
- `remove(Object key)`: 지정된 키의 매핑을 제거합니다.
- `containsKey(Object key)`: 맵에 지정된 키가 포함되어 있는지 확인합니다.
- `keySet()`: 맵의 모든 키를 포함하는 `Set`을 반환합니다.
- `values()`: 맵의 모든 값을 포함하는 `Collection`을 반환합니다.

### 5. 컬렉션 활용 예제

#### 5.1. 리스트 예제
```java
import java.util.ArrayList;
import java.util.List;

public class ListExample {
    public static void main(String[] args) {
        List<String> fruits = new ArrayList<>();
        fruits.add("Apple");
        fruits.add("Banana");
        fruits.add("Cherry");
        
        for (String fruit : fruits) {
            System.out.println(fruit);
        }
        
        System.out.println("Second fruit: " + fruits.get(1)); // Banana
        fruits.remove("Apple");
        System.out.println("After removal: " + fruits);
    }
}
```

#### 5.2. 집합 예제
```java
import java.util.HashSet;
import java.util.Set;

public class SetExample {
    public static void main(String[] args) {
        Set<String> colors = new HashSet<>();
        colors.add("Red");
        colors.add("Green");
        colors.add("Blue");
        colors.add("Green"); // 중복 요소는 추가되지 않음
        
        for (String color : colors) {
            System.out.println(color);
        }
        
        System.out.println("Contains Red? " + colors.contains("Red"));
    }
}
```

#### 5

.3. 맵 예제
```java
import java.util.HashMap;
import java.util.Map;

public class MapExample {
    public static void main(String[] args) {
        Map<String, Integer> ageMap = new HashMap<>();
        ageMap.put("Alice", 30);
        ageMap.put("Bob", 25);
        ageMap.put("Charlie", 35);
        
        System.out.println("Alice's age: " + ageMap.get("Alice"));
        
        ageMap.remove("Bob");
        
        for (Map.Entry<String, Integer> entry : ageMap.entrySet()) {
            System.out.println(entry.getKey() + ": " + entry.getValue());
        }
    }
}
```

### 6. 동기화된 컬렉션
컬렉션 프레임워크는 기본적으로 스레드 안전하지 않습니다. 멀티스레드 환경에서 안전하게 사용하려면 동기화된 컬렉션을 사용해야 합니다. 자바는 `Collections` 클래스를 통해 동기화된 컬렉션을 제공합니다.
```java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class SynchronizedCollectionExample {
    public static void main(String[] args) {
        List<String> syncList = Collections.synchronizedList(new ArrayList<>());
        syncList.add("One");
        syncList.add("Two");
        
        synchronized (syncList) {
            for (String item : syncList) {
                System.out.println(item);
            }
        }
    }
}
```

### 7. 불변 컬렉션
자바 9부터는 불변 컬렉션을 쉽게 만들 수 있는 팩토리 메서드를 제공합니다.
```java
import java.util.List;
import java.util.Set;
import java.util.Map;

public class ImmutableCollectionExample {
    public static void main(String[] args) {
        List<String> immutableList = List.of("A", "B", "C");
        Set<String> immutableSet = Set.of("X", "Y", "Z");
        Map<String, Integer> immutableMap = Map.of("Key1", 1, "Key2", 2);
        
        System.out.println(immutableList);
        System.out.println(immutableSet);
        System.out.println(immutableMap);
    }
}
```

### 요약
자바의 컬렉션 프레임워크는 데이터를 효율적으로 저장하고 조작할 수 있는 다양한 자료 구조와 유틸리티를 제공합니다. `List`, `Set`, `Queue`, `Map` 등의 주요 인터페이스와 이를 구현한 다양한 클래스들을 활용하여 데이터 관리를 효과적으로 할 수 있습니다. 또한, 동기화된 컬렉션과 불변 컬렉션을 통해 멀티스레드 환경에서 안전하게 사용할 수 있습니다. 컬렉션 프레임워크를 잘 활용하면 자바 프로그램의 복잡한 데이터 관리 작업을 간단하고 효율적으로 처리할 수 있습니다.

---

*이 글은 원래 Velog에 2024-07-16에 올린 글입니다. 원문: [[Java] 컬렉션 프레임워크](https://velog.io/@du-log/Java-컬렉션-프레임워크)*
