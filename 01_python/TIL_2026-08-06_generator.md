# 2026-08-06 TIL

## 오늘 배운 것
- 제너레이터는 `yield`로 값을 하나씩 내보내는 함수다. 결과를 리스트로 다 만들어 두지 않는다
- 제너레이터 함수를 부르면 바로 실행되지 않고, `for`나 `next()`로 꺼낼 때 다음 `yield`까지만 실행된다
- 데코레이터는 함수를 받아서 앞뒤에 기능을 붙인 새 함수를 돌려주는 함수다
- `@timer`를 함수 위에 붙이는 건 `load = timer(load)`라고 쓰는 것과 같다

## 왜 중요한가
- 큰 파일을 리스트로 전부 읽으면 메모리가 부족해질 수 있는데, 한 줄씩 내보내면 지금 처리하는 줄만 들고 있으면 된다
- LLM 답변이 글자 단위로 나오는 스트리밍도 `for`로 하나씩 꺼내 쓰는 모양이라 읽는 법이 같다
- FastAPI의 `@app.get`이나 LangChain의 `@tool`처럼 라이브러리에서 데코레이터를 많이 쓴다. 원리를 알면 `@`가 붙은 줄을 읽을 수 있다

## 코드/예시
```python
def read_chunks(text, size):
    print("시작")
    for i in range(0, len(text), size):
        yield text[i:i + size]

chunks = read_chunks("환불은 7일 안에", 4)
print("아직 실행 안 됨")
print(next(chunks))
print(list(chunks))
print(list(chunks))
# 아직 실행 안 됨
# 시작
# 환불은 
# ['7일 안', '에']
# []
```

```python
from functools import wraps

def log_call(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        print(f"{func.__name__} 시작")
        result = func(*args, **kwargs)
        print(f"{func.__name__} 끝")
        return result
    return wrapper

@log_call
def search(query):
    return [query + " 규정"]

print(search("환불"))
print(search.__name__)
# search 시작
# search 끝
# ['환불 규정']
# search
```

## 헷갈렸던 부분 & 해결
- 함수를 불렀는데 "시작"이 안 찍혀서 고장인 줄 알았다. 제너레이터는 값을 처음 꺼낼 때 실행을 시작한다
- 제너레이터도 리스트처럼 여러 번 돌 수 있는 줄 알았는데 한 번 다 꺼내면 비어 있다. 다시 쓰려면 함수를 새로 부르거나 `list()`로 저장해 둬야 한다
- 데코레이터의 `wrapper`에서 `return result`를 빼먹으면 원래 함수가 값을 돌려줘도 결과가 None이 된다
- `@wraps(func)`가 없어도 돌아가긴 하는데 `search.__name__`이 `wrapper`로 바뀐다. 이름과 docstring을 유지하려면 붙여야 한다

## 내일 더 파볼 것
- 횟수처럼 값을 받는 데코레이터(`@retry(3)`)는 왜 함수가 한 겹 더 필요한지
- 데이터와 함수를 하나로 묶는 클래스
