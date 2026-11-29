---
title: "[JS]this"
description: "this는 함수 내에서 함수 호출 맥락(context)를 의미한다. 맥락이라는 것은 상황에 따라서 달라진다는 의미인데 즉 함수를 어떻게 호출하느냐에 따라서 this가 가리키는 대상이 달라진다는 뜻이다."
date: 2024-07-08T04:24:54.116Z
updatedDate: 2026-10-31T04:28:48.384Z
tags: ["JavaScript"]
draft: false
source: manual
category: "프론트엔드"
series: "JavaScript"
seriesOrder: 19
---

`this`는 함수 내에서 함수 호출 `맥락(context)를 의미`한다. 맥락이라는 것은 상황에 따라서 달라진다는 의미인데 즉 함수를 어떻게 호출하느냐에 따라서 this가 가리키는 대상이 달라진다는 뜻이다. 함수와 객체의 관계가 느슨한 자바스크립트에서 this는 이 둘을 연결시켜주는 실질적인 연결점의 역할을 한다.

## 함수호출

함수를 호출했을 때 this는 무엇을 가르키는지 살펴보자. this는 전역객체인 window와 같다.

```javascript
function func(){
    if(window === this){
        document.write("window === this");
    }
}
func();
```

결과

```javascript
window === this
```

## 메소드의 호출

객체의 소속인 메소드의 this는 그 객체를 가르킨다.

```javascript
var o = {
    func : function(){
        if(o === this){
            document.write("o === this");
        }
    }
}
o.func();
```

결과

```javascript
o === this
```

## 생성자의 호출

아래 코드는 함수를 호출했을 때와 new를 이용해서 생성자를 호출했을 때의 차이를 보여준다.

```javascript
var funcThis = null; 
 
function Func(){ //생성자
    funcThis = this;
}
var o1 = Func();//new 안씀 ->Func()를 함수로 호출하면 this는 window를 가리킨다.
if(funcThis === window){
    document.write('window <br />');
}
 
var o2 = new Func();//new 씀 ->Func()의 this의 값이 생성될 객체를 가리킴
if(funcThis === o2){
    document.write('o2 <br />');
}
```

결과

```javascript
window 
o2
```

생성자는 빈 객체를 만든다. 그리고 이 객체내에서 this는 만들어진 객체를 가르킨다. 이것은 매우 중요한 사실이다. 생성자가 실행되기 전까지는 객체는 변수에도 할당될 수 없기 때문에 this가 아니면 객체에 대한 어떠한 작업을 할 수 없기 때문이다.

```javascript
function Func(){
    document.write(o);
}
var o = new Func();
```

결과는 아래와 같다.

```javascript
undefined
```

## apply , call

```javascript
function sum(){return x+y;} //함수리터럴
sum(1,2); //3
var sum2=new Function('x','y','return x+y;');
sum(1,2); //3
//생성자 함수를 호출하였다. 첫번째 , 두번째 인자로 x,y는 매개변수가 되는 것이고 
//마지막 인자가 본문에 해당되는 것이다.
//var a={ } -> 객체 리터럴
//var a=[ 1,2,3]; -> 배열리터럴
```

함수의 메소드인 apply, call을 이용하면 this의 값을 제어할 수 있다.

```javascript
var o = {}
var p = {}
function func(){
    switch(this){
        case o:
            document.write('o<br />');
            break;
        case p:
            document.write('p<br />');
            break;
        case window:
            document.write('window<br />');
            break;          
    }
}
func();//this의 값은 window
func.apply(o);//this의 값 : o 
func.apply(p);//this의 값: p
```

결과

```javascript
window
o
p
```

객체에 소속되어있는 메소드는 객체가 주인이고 메소드가 노예와 같은 상태이다.

---

*이 글은 원래 Velog에 2024-07-08에 올린 글입니다. 원문: [[JS]this](https://velog.io/@du-log/this)*
