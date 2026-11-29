---
title: "[JS]생성자와 new"
description: "객체란 서로 연관된 변수와 함수를 그룹핑한 그릇이라고 할 수 있다. 객체 내의 변수를 프로퍼티(property) 함수를 메소드(method)라고 부른다."
date: 2024-07-08T04:23:26.288Z
updatedDate: 2026-10-31T04:15:15.465Z
tags: ["JavaScript"]
draft: false
source: manual
category: "프론트엔드"
series: "JavaScript"
seriesOrder: 17
---

객체란 서로 연관된 변수와 함수를 그룹핑한 그릇이라고 할 수 있다. 객체 내의 `변수를 프로퍼티(property)` `함수를 메소드(method)`라고 부른다. 객체를 만들어보자.

```javascript
var person = {} //비어있는 객체 (object)
person.name = 'du';
person.introduce = function(){
    return 'My name is '+this.name;
}
document.write(person.introduce());

//object라는 그릇 안에 name이라는 변수를 담은 것이고 그 내용은 du
//변수에 담겨있는 내용을 주로 프로퍼티 혹은 속성이라 함
//introduce 라는 프로퍼티 있음, 안에 담겨 있는 값은 함수 즉, 메소드라 함
```

객체를 만드는 과정에 분산되어 있다. 객체를 정의 할 때 값을 셋팅하도록 코드를 바꿔보자.

```javascript
var person = {
    'name' : 'du',
    'introduce' : function(){
        return 'My name is '+this.name;
    }
}
document.write(person.introduce());
```

```javascript
var person1 = {
    'name' : 'du',
    'introduce' : function(){
        return 'My name is '+this.name;
    }
}
var person2 = {
    'name' : 'vista',
    'introduce' : function(){
        return 'My name is '+this.name;
    }
}

//메소드 정의하는 부분 중복되어 있다. 
// -> 코드의 가독성이 안좋아지고 양이 많이진다.
//중복 제거 = 생성자, new
```

## 생성자

생성자(constructor)는 객체를 만드는 역할을 하는 함수다. 자바스크립트에서 함수는 재사용 가능한 로직의 묶음이 아니라 객체를 만드는 창조자라고 할 수 있다.

```javascript
function Person(){}
var p = new Person(); //생성자, 객체를 생성한다. new로 인해 비어있는 객체 생성
//var p={}와 같아진다.
p.name = 'du';
p.introduce = function(){
    return 'My name is '+this.name; 
}
document.write(p.introduce());
```

함수를 호출할 때 new을 붙이면 새로운 객체를 만든 후에 이를 리턴한다. 위의 코드는 새로운 객체를 변수 p에 담았다. 여러사람을 위한 객체를 만든다면 아래와 같이 코드를 작성해야 할 것이다.

```javascript
function Person(){}
var p1 = new Person();
p1.name = 'du';
p1.introduce = function(){
    return 'My name is '+this.name; 
}
document.write(p1.introduce()+"<br />");
 
var p2 = new Person();
p2.name = 'vista';
p2.introduce = function(){
    return 'My name is '+this.name; 
}
document.write(p2.introduce());
```

별로 개선된 것이 없다.

```javascript
function Person(name){
    this.name = name;
    this.introduce = function(){
        return 'My name is '+this.name; 
    }   
}
var p1 = new Person('du');
document.write(p1.introduce()+"<br />");
 
var p2 = new Person('vista');
document.write(p2.introduce());

//중요한 것: 2개의 생성자를 만들었고 du와 vista를 만들어 전달하고 있다.
//즉, introudce라는 코드가 굉장히 간편해졌다는 것이 중요하다
//이걸 통해서 생성자가 하는 일은 객체에 대한 초기화라는 것을 알 수 있다. 
//
```

생성자 내에서 이 객체의 프로퍼티를 정의하고 있다. 이러한 작업을 초기화라고 한다. 이를 통해서 코드의 재사용성이 대폭 높아졌다.

코드를 통해서 알 수 있듯이 생성자 함수는 일반함수와 구분하기 위해서 첫글자를 대문자로 표시한다.

---

*이 글은 원래 Velog에 2024-07-08에 올린 글입니다. 원문: [[JS]생성자와 new](https://velog.io/@du-log/생성자와-new-su2jk26f)*
