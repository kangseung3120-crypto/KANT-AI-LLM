# 2026-08-05 TIL

## 오늘 배운 것
- 같은 답을 내는 코드라도 입력이 커질 때 느려지는 정도가 다르다
- 버블 정렬은 이웃한 두 값을 비교해서 바꾸고, 한 번 훑을 때마다 가장 큰 값이 뒤로 간다. 데이터가 2배면 비교는 약 4배가 된다
- 이진 탐색은 정렬된 리스트에서 가운데를 보고 절반씩 버린다. 100만 개도 20번 정도면 찾는다
- 두 수의 합은 이미 본 숫자를 딕셔너리에 적어 두면 한 번만 훑고 끝난다
- 실무에서는 정렬은 `sorted`, 정렬된 리스트에서 자리 찾기는 `bisect`를 쓴다

## 왜 중요한가
- 데이터 10개로 시험할 때는 다 빠르다. 반복문이 두 겹인 코드는 데이터가 커진 다음에야 문제가 드러난다
- 직접 짜 봐야 "이 코드가 왜 느리지?"를 볼 때 반복문 안에서 리스트를 또 뒤지고 있는지부터 의심하게 된다
- 코딩 테스트에서 이중 반복문으로 시간 초과가 나면 딕셔너리나 이진 탐색으로 바꿀 수 있는지 보면 된다

## 코드/예시
```python
def binary_search(items, target):
    lo, hi = 0, len(items) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            lo = mid + 1      # 왼쪽 절반을 버린다
        else:
            hi = mid - 1      # 오른쪽 절반을 버린다
    return -1

s = [1, 3, 5, 7, 9, 11, 13]
print(binary_search(s, 11), binary_search(s, 4))    # 5 -1
```

```python
def two_sum(nums, target):
    seen = {}                          # 값 -> 위치
    for i, n in enumerate(nums):
        if target - n in seen:         # 필요한 짝을 이미 봤는지
            return seen[target - n], i
        seen[n] = i
    return None

print(two_sum([2, 7, 11, 15], 26))     # (2, 3)
print(two_sum([3, 3], 6))              # (0, 1)
```

버블 정렬도 직접 만들어서 `sorted`와 결과를 비교해 봤다. 무작위 리스트 100개로 비교하면 빈 리스트나 같은 값이 섞인 경우까지 한꺼번에 확인된다.

```python
import random

def bubble_sort(items):
    items = items[:]                       # 원본은 그대로 둔다
    n = len(items)
    for i in range(n - 1):
        for j in range(n - 1 - i):         # 뒤에 자리 잡은 i개는 안 본다
            if items[j] > items[j + 1]:
                items[j], items[j + 1] = items[j + 1], items[j]
    return items

for _ in range(100):
    arr = [random.randint(0, 50) for _ in range(random.randint(0, 10))]
    assert bubble_sort(arr) == sorted(arr)
```

## 헷갈렸던 부분 & 해결
- `while lo < hi`로 쓰면 될 줄 알았는데 한 칸 남았을 때 확인을 안 하고 끝나서 양 끝 값을 못 찾는다. `<=`여야 한다
- `lo = mid`로 쓰면 범위가 안 줄어서 무한 반복에 빠질 수 있다. 방금 본 mid는 답이 아니니까 `mid + 1`로 넘어가야 한다
- 정렬 안 된 리스트에도 이진 탐색이 되는 줄 알았는데, 절반을 버려도 된다는 근거가 정렬이라 결과를 믿을 수 없다
- 두 수의 합에서 숫자를 먼저 저장하고 짝을 찾으면 자기 자신과 짝이 될 수 있다. 먼저 찾아보고 나서 저장해야 한다

## 내일 더 파볼 것
- `bisect_left`와 `bisect_right`로 특정 구간에 값이 몇 개인지 세기
- 딕셔너리로 찾는 게 리스트로 찾는 것보다 왜 빠른지
