# 2026-08-07 TIL

## 오늘 배운 것
- `*args`는 남는 위치 인자를 튜플로, `**kwargs`는 이름 붙은 인자를 딕셔너리로 모아 준다
- 함수를 부를 때 쓰는 `*`와 `**`는 반대로 묶음을 풀어서 넘긴다
- pytest는 `test_`로 시작하는 파일과 함수를 찾아서 실행하고, `assert`가 틀리면 실패로 알려 준다
- 에러가 나야 맞는 경우는 `pytest.raises`로 확인한다
- logging은 DEBUG, INFO, WARNING, ERROR처럼 단계를 나눠 기록하고, 필요한 단계만 볼 수 있다

## 왜 중요한가
- 라이브러리 함수에 `**kwargs`가 있으면 옵션이 다른 함수로 그대로 전달되는 경우가 많다. 모르면 어디에 쓰이는 값인지 찾기 어렵다
- 테스트를 만들어 두면 코드를 고친 다음에 예전에 되던 게 깨졌는지 바로 알 수 있다
- `print`는 나중에 하나씩 지워야 하지만 로그는 레벨만 바꾸면 안 보이게 할 수 있고 시간도 같이 남는다

## 코드/예시
```python
def request(url, *args, timeout=10, **kwargs):
    return url, args, timeout, kwargs

print(request("/docs", 1, 2, page=3))
# ('/docs', (1, 2), 10, {'page': 3})

options = {"timeout": 5, "page": 1}
print(request("/docs", **options))
# ('/docs', (), 5, {'page': 1})
```

정상인 경우, 경계값, 에러가 나야 하는 경우를 나눠서 테스트를 썼다.

```python
# test_grade.py   ->  pytest -q test_grade.py
import logging
import pytest

logger = logging.getLogger(__name__)

def grade(score):
    if not 0 <= score <= 100:
        logger.warning("범위를 벗어난 점수: %s", score)
        raise ValueError("점수는 0~100이어야 합니다.")
    return "통과" if score >= 60 else "재시험"

def test_normal():
    assert grade(85) == "통과"

def test_boundary():
    assert grade(60) == "통과"
    assert grade(59) == "재시험"

def test_invalid():
    with pytest.raises(ValueError):
        grade(101)
```

## 헷갈렸던 부분 & 해결
- `args`와 `kwargs`가 정해진 문법인 줄 알았는데 이름은 관례고 별표가 문법이었다
- `logger.info()`를 썼는데 아무것도 안 나와서 고장인 줄 알았다. 기본 설정은 WARNING부터 보여 줘서 `logging.basicConfig(level=logging.INFO)`를 먼저 해야 한다
- 85점처럼 잘되는 경우만 테스트하면 충분한 줄 알았는데 `>=`를 `>`로 잘못 써도 통과한다. 60점 같은 경계값을 넣어야 잡힌다
- 테스트가 전부 통과하면 버그가 없는 줄 알았는데 내가 적은 경우만 확인된 것이다

## 내일 더 파볼 것
- 여러 입력을 한 번에 테스트하는 `pytest.mark.parametrize`
- 숫자 계산을 한꺼번에 하는 NumPy 배열
