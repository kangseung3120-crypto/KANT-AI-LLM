interface ErrorMessageProps {
  /** 사용자용 안내 */
  text: string;
  /** 서버가 준 오류 코드 (invalid_input 등). 로컬 확인용으로 작게 붙인다. 없으면 숨긴다 */
  code?: string | null;
}

/** 오류 안내: 빨간 상자. 대화 영역(role=log) 안에 그려져 새 오류만 스크린 리더에 알린다 */
export function ErrorMessage({ text, code }: ErrorMessageProps) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
      <p className="break-words whitespace-pre-wrap">{text}</p>
      {code ? <p className="mt-1 font-mono text-[11px] font-normal opacity-70">{code}</p> : null}
    </div>
  );
}
