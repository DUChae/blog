---
title: "[JS]Javascript와 정규표현식"
description: "정규표현식(regular expression)은 문자열에서 특정한 문자를 찾아내는 도구다. 이 도구를 이용하면 수십줄이 필요한 작업을 한줄로 끝낼 수 있다.정규표현식은 하나의 언어라고 할 수 있다."
date: 2024-07-08T04:14:08.265Z
updatedDate: 2026-11-26T07:01:47.676Z
tags: ["JavaScript"]
draft: false
source: manual
category: "프론트엔드"
series: "JavaScript"
seriesOrder: 11
---

## 정규표현식

정규표현식(regular expression)은 `문자열에서 특정한 문자를 찾아내는 도구`다. 이 도구를 이용하면 수십줄이 필요한 작업을 한줄로 끝낼 수 있다.

정규표현식은 하나의 언어라고 할 수 있다. 그러므로 본 수업에서 정규표현식의 모든 것을 다루는 것은 불가능하다. 본 글은 아래와 같은 전략을 취하고 있다.

1. 입문자에게 정규표현식이 무엇인가에 대한 개념을 알려준다. 초심자에게는 사용법까지 공부하는 것은 무리다. 나중에 문자를 처리해야하는 상황이 생겼을 때 이곳을 찾아오거나 본 수업을 완주했을 때 마지막 단계로 본 수업을 공부한다.
2. 정규표현식을 이미 알고 있는 개발자에게는 정규표현식을 자바스크립트에서는 어떻게 사용하는가를 알려준다.
3. 정규표현식(正規表現式, Regular Expression)은 문자열을 처리하는 방법 중의 하나로 특정한 조건의 문자를 '검색'하거나 '치환'하는 과정을 매우 간편하게 처리 할 수 있도록 하는 수단이다.

예를 들어, 네이버 주소인 [http://naver.com을](http://naver.com을) 링크로 처리하고 싶다면  
  

```html
<a href = "http://naver.com">http://naver.com</a>입니다.
```

이렇게 처리해 줄 수는 있지만 수천줄에 달한다면 바꾸는게 쉽지 않을 것이다. 이 것을 프로그래밍적으로 아주 짧게 표현해 줄 수 있는 것이 정규표현식이다.

## 정규표현식 생성

정규표현식은 두가지 단계로 이루어진다. 하나는 컴파일(compile) 다른 하나는 실행(execution)이다. 우선 컴파일부터 알아보자.

### 컴파일

컴파일은 검출하고자 하는 패턴을 만드는 일이다. 즉, 패턴을 찾는 것이다. 우선 정규표현식 객체를 만들어야 한다. 객체를 만드는 방법은 두가지가 있다. a라는 텍스트를 찾아내는 정규표현식을 만들어보자.

### 정규표현식 리터럴

```javascript
var pattern = /a/ 
```

우리가 찾고자하는 단어 a 의 앞에 / 를 붙여주고 /로 닫는다. 이 / 와 / 사이의 a가 찾고자하는 대상이다라는 것을 컴퓨터에게 알려준다. 그것을 pattern이라는 변수에 담으면 우리가 찾고자하는 것을 찾을 수 있다.

### 정규표현식 객체 생성자

```javascript
var pattern = new RegExp('a');
```

RegularExpression의 약자이며 new를 통해 정규표현식 객체를 만들었다. 그리고 괄호 안에 찾고자하는 패턴이 a라는 문자라는 것을 나타냈다. 즉 , 정규표현식 리터럴과 객체 생성자는 같다

### 정규표현식 메소드 실행

정규표현식을 컴파일해서 객체를 만들었다면 이제 문자열에서 원하는 문자를 찾아내야 한다.

### RegExp.exec()

```javascript
var pattern = /a/;
console.log(pattern.exec('abcdef')); // ["a"]

console.log(pattern.exec('bcedfg')); // null


var pattern = /a./; //문자열 a 뒤에 . 을 찍었다. 여기서 '.'은 문자를 뜻함
// '.'앞에는 무조건 a가 있어야한다. a로 시작하는 문자열을 추출

패턴이 있는 정보를 찾아서 배열로 리턴하는 함수!
패턴을 추출하는 것이 주목적
```

### RegExp.test()

test는 인자 안에 패턴에 해당되는 문자열이 있으면 true, 없으면 false를 리턴한다.

```javascript
console.log(pattern.test('abcdef')); // true
console.log(pattern.test('bcdefg')); // false

찾는 패턴이 있는지 없는지 존재 유무를 판단하는 함수!
```

## 문자열 메소드 실행

문자열 객체의 몇몇 메소드는 정규표현식을 사용할 수 있다.

### String.match()

RegExp.exec()와 비슷하다.

```javascript
var pattern = /a/;
var str = 'abcdef';
str.match(pattern); //["a"]

console.log('abcdef'.match(pattern)); // ["a"]
console.log('bcdefg'.match(pattern)); // null
```

### String.replace()

문자열에서 패턴을 검색해서 이를 변경한 후에 변경된 값을 리턴한다.

```javascript
var str='abcdef';
str.replace(pattern, 'A'); //"Abcdef"
console.log('abcdef'.replace(pattern, 'A'));  // Abcdef
```

## 옵션

정규표현식 패턴을 만들 때 옵션을 설정할 수 있다. 옵션에 따라서 검출되는 데이터가 달라진다.

### i

i를 붙이면 대소문자를 구분하지 않는다.

```javascript
var xi = /a/; //i옵션을 사용하지 않겠다.
console.log("Abcde".match(xi)); // null
var oi = /a/i; //  i를 주게되면 대문자 소문자를 구분하지 않게된다.
console.log("Abcde".match(oi)); // ["A"];
```

### g

g를 붙이면 검색된 모든 결과를 리턴한다.

```javascript
var xg = /a/;
console.log("abcdea".match(xg)); //["a"]만 나온다.
var og = /a/g;
console.log("abcdea".match(og)); // ["a","a"]가 나온다.
```

둘 다 사용할 수 있는데

```javascript
var ig=/a/ig; //대문자와 소문자를 구분하지 않고, 패턴에 해당하는 모든 문자를 찾겠다
console.log("AabcdAa".match(ig)); //["A","a","A","a"]가 나온다.
```

## 사례

### 캡처

괄호안의 패턴은 마치 변수처럼 재사용할 수 있다. 이 때 기호 $를 사용하는데 아래 코드는 hello와 world의 순서를 역전시킨다.

```javascript
var pattern = /(\w+)\s(\w+)/; 
//괄호는 그룹을 의미한다. 'w'는 문자를 의미 (A~Z,a~z,0~9). 
//'+'는 하나 이상을 의미 (A가 1개여도, 2개여도 가능)
//'\s'는 공백 의미
var str = "hello world";
var result = str.replace(pattern, "$2, $1");
console.log(result);
// 결과값 : everybody, coding
// 문자열에 담겨 있는 값을 치환하는데 pattern에 담겨 있는 값을 뒤에 있는 값으로!
// '$2'는 두번째 그룹을 의미하고 '$1'은 첫번째 그룹을 의미한다.
// 그 사이에 ','가 있으니 everybody, coding이 나오는 것이다. 
```

그룹을 지정하고 그 그룹을 가지고 와서 사용하는 개념을 ‘캡쳐’라고 한다.

---

*이 글은 원래 Velog에 2024-07-08에 올린 글입니다. 원문: [[JS]Javascript와 정규표현식](https://velog.io/@du-log/Javascript와-정규표현식)*
