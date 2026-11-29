---
title: "[JS] Object"
description: "Object 객체는 객체의 가장 기본적인 형태를 가지고 있는 객체이다. 다시 말해서 아무것도 상속받지 않는 순수한 객체다. 자바스크립트에서는 값을 저장하는 기본적인 단위로 Object를 사용한다."
date: 2024-07-08T05:08:59.619Z
updatedDate: 2026-10-31T04:15:13.235Z
tags: ["JavaScript"]
draft: false
source: manual
category: "프론트엔드"
series: "JavaScript"
seriesOrder: 23
---

## Object란?
Object 객체는 객체의 가장 기본적인 형태를 가지고 있는 객체이다. 다시 말해서 아무것도 상속받지 않는 순수한 객체다. 자바스크립트에서는 값을 저장하는 기본적인 단위로 Object를 사용한다.

```javascript
var grades = {'du': 10, 'spe': 6, 'vista': 80};
```

동시에 자바스크립트의 모든 객체는 Object 객체를 상속 받는데, 그런 이유로 모든 객체는 Object 객체의 프로퍼티를 가지고 있다.

모든 객체의 원형이다. Object의 prototype은 모든 객체가 사용할 수 있는 기능이다.  
모든 객체가 공통된 기능을 갖아야한다면 object의 prototype으로 지정했을 것이다.  

또한 Object 객체를 확장하면 모든 객체가 접근할 수 있는 API를 만들 수 있다. 아래는 Object 객체를 확장한 사례다.

```javascript
//Object.keys()
var arr = ["a","b","c"];
console.log('Object.keys(arr)',Object.keys(arr));
var o={"name":"du","age":20,"city":seoul"}
Object.keys(o); //["name","age","city"] 가 나온다
//즉 어떤 객체가 갖고있는 key값을 수집하여 배열로 만드는 것이 Objet.keys()


//Object.prototype.toString()
//toString: 객체가 어떤 값이 무엇인가를 사람이 보기 좋게 출력해주는 메소드
//여기서는 prototype.toString인 것이 중요하다.
var o = new Object();
console.log('o.toString()',o.toString()); //"[object Object]"

var a= new Array(1,2,3);
console.log('a.toString()',a.toString());//"1,2,3" 값만 출력
//중요한 것은 어떤 메소드는 Object.keys이고 어떤 것은 Object.prototype.toString
//이라는 것이다.
//이 차이는 어디서 오는가? 어떻게 사용하는가?
//prototype이 있는 것은 객체를 만들고 식별자.toString으로 된다.
//prototype이 없는 것은 Object.keys(arr) 로 인자를 전달해서 실행한다.
//Object.keys에서 Object는 생성자 함수일 것이다.
//Object.keys=function(){}

//Object.prototype.toString=function(){}
//이 생성자 함수를 이용해서 new Object()를 실행하는 순간에 객체를 만들고
//프로토타입이라는 특수한 프로퍼티의 저장되어 있는 원형의 객체가 생성된다.
//그렇게 생성된 객체는 toString을 실행할 수 있다. 
//Object라는 객체는 모든 객체의 부모라고 할 수 있다 했는데 Array라는 객체를 생성할 때도
//Object를 부모로 하는 객체가 만들어진다. 그래서 a.toString을 사용할 수 있다.
```

## Object확장

```javascript

var o={"name":"du","age":20,"city":seoul"}
console.log(o.contain('du'));
//contain은 인자가 메소드에 있다면 true 없다면 false를 리턴함
//value가 있는지 없는지 체크하는 것
var a= ['du','spe','vista'];
console.log(a.contain('du'));
//배열에서도 적용 가능하다.
```

  

```javascript
Object.prototype.contain = function(needle) {
    for(var name in this){
        if(this[name] === needle){
            return true;
        }
    }
    return false;
}
var o = {'name':'du', 'city':'seoul'}
console.log(o.contain('du'));
var a = ['du','spe','vista'];
console.log(a.contain('spe'));
```

## Object확장의 위험

그런데 Object 객체는 확장하지 않는 것이 바람직하다. 왜냐하면 `모든 객체에 영향을 주기 때문`이다.

확장 후에 아래 코드를 실행해보자.

```javascript
for(var name in o){
    console.log(name);  
}
```

결과

```javascript
name
contain
```

확장한 프로퍼티인 contain이 포함되어 있다. 객체가 기본적으로 가지고 있을 것으로 예상하고 있는 객체 외에 다른 객체를 가지고 있는 것은 개발자들에게 혼란을 준다. 이 문제를 회피하기 위해서는 프로퍼티의 해당 객체의 소속인지를 체크해볼 수 있는 hasOwnProperty를 사용하면 된다.

```javascript
for(var name in o){
    if(o.hasOwnProperty(name))
        console.log(name);  
}
```

`hasOwnProperty`는 `인자로 전달된 속성의 이름이 객체의 속성인지 여부를 판단`한다. 만약 prototype으로 상속 받은 객체라면 false가 된다.

---

*이 글은 원래 Velog에 2024-07-08에 올린 글입니다. 원문: [[JS] Object](https://velog.io/@du-log/JS-Object)*
