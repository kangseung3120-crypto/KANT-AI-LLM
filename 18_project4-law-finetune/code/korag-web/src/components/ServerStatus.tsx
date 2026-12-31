import type { HealthState } from "../hooks/useHealth";

const DOT_CLASS: Record<HealthState["kind"], string> = {
  checking: "bg-zinc-400 motion-safe:animate-pulse",
  ok: "bg-emerald-500",
  offline: "bg-red-500",
};

const STATUS_TEXT: Record<HealthState["kind"], string> = {
  checking: "확인 중...",
  ok: "서버 정상",
  offline: "연결 안 됨",
};

interface ServerStatusProps {
  state: HealthState;
}

/** 서버 상태(/health) 한 줄 + 서버가 알려 준 모델 버전 (MODEL_VERSION) */
export function ServerStatus({ state }: ServerStatusProps) {
  const modelVersion = state.kind === "ok" ? state.health.modelVersion : null;
  return (
    <div role="status" className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
      <p className="flex items-center gap-2">
        <span
          className={`size-2 shrink-0 rounded-full ${DOT_CLASS[state.kind]}`}
          aria-hidden="true"
        />
        {STATUS_TEXT[state.kind]}
      </p>
      {modelVersion !== null ? (
        <p className="text-zinc-500 dark:text-zinc-400">
          모델 버전: <span className="font-mono">{modelVersion}</span>
        </p>
      ) : null}
    </div>
  );
}
