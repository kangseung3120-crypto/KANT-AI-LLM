# 2026-11-02 TIL

## 오늘 배운 것
- 색인을 갱신할 때는 v1을 두고 v2를 따로 만들고, 문서 해시로 바뀐 것만 다시 넣는다
- LLM 심판은 사람이 채점한 답과 맞춰 본 다음에 쓴다
- 캐시 키에는 질문뿐 아니라 tenant, 프롬프트 버전, 색인 버전을 넣는다
- 배포 전에 품질과 보안 검사를 한꺼번에 돌리고 하나라도 실패하면 종료 코드 1로 배포를 막는다

## 왜 중요한가
- 캐시 키에 tenant가 없으면 다른 회사 답변이 나갈 수 있고, 색인 버전이 없으면 규정이 바뀌어도 옛날 답이 나간다
- 통과 기준을 결과를 본 다음에 정하면 원하는 결론에 숫자를 맞추게 된다. 코드로 먼저 적어 둔다

## 코드/예시
```python
import hashlib, json, re

def cache_key(*, tenant, prompt_version, index_version, question):
    q = re.sub(r"\s+", " ", question).strip().rstrip("?!. ")
    raw = json.dumps([tenant, prompt_version, index_version, q], ensure_ascii=False)
    return "qa:" + hashlib.sha256(raw.encode()).hexdigest()[:16]

base = dict(tenant="a", prompt_version="v1", index_version="v1")
print(cache_key(**base, question="숙박비 한도는?") == cache_key(**base, question=" 숙박비  한도는 "))   # True
print(cache_key(**base, question="숙박비 한도는?")
      == cache_key(**{**base, "index_version": "v2"}, question="숙박비 한도는?"))                    # False
```

## 헷갈렸던 부분 & 해결
- 뜻이 비슷하면 캐시를 재사용해도 될 줄 알았는데, 교안 예시에서 국내와 해외 숙박비 질문의 유사도가 0.98로 진짜 같은 뜻인 쌍보다 높았다. 단어 하나로 금액이 바뀌는 질문에는 위험하다
- 검색 점수가 낮으면 보류하면 될 줄 알았는데 답이 없는 질문도 0.817~0.858이 나와서 답이 있는 질문과 구간이 겹친다. 보류는 답변 단계에서 판단해야 한다
- 재정렬을 붙이면 당연히 좋아질 줄 알았는데 교안 데이터에서는 점수가 내려가고 지연이 3배 이상 늘어서 Dense를 골랐다
- 공격 문장 하나를 막았으니 됐다고 생각했는데 영어로 바꾸거나 역할극으로 감싸면 다른 입력이 된다. 정상 질문도 같이 돌려야 무조건 거절하는 걸 안전하다고 착각하지 않는다

## 내일 더 파볼 것
- 심판 모델의 일치율이 기준을 넘었을 때도 틀린 사례를 읽어 보기
- CI에 게이트를 붙이고 일부러 실패시켜서 배포가 멈추는지 확인하기
