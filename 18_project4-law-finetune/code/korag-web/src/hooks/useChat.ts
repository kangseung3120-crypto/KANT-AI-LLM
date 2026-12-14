import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import { useApi } from "./useApi";
import { useChatHistory } from "./useChatHistory";
import { useStorage } from "./useStorage";
import { useUndoDelete, type DeletedConversation } from "./useUndoDelete";
import { RequestError } from "../api/client";
import type { QueryRequest } from "../api/types";
import {
  answerFromResponse,
  newId,
  withAnswerState,
  withQuestion,
  type AnswerState,
  type Conversation,
  type Message,
} from "../lib/chat";
import { saveCurrentId, type SaveResult } from "../lib/history";
import { logWarning } from "../lib/logger";

/** 새 대화 화면의 메시지. 렌더마다 새 배열을 만들지 않는다 */
const NO_MESSAGES: Message[] = [];

/** 답을 받는 요청 하나 (POST /query) */
interface AskVariables {
  /** 답을 받는 대화 */
  conversationId: string;
  request: QueryRequest;
  /** 사용자가 중지하면 끊는다 */
  signal: AbortSignal;
}

/** useChat 이 돌려주는 대화 목록 상태와 동작 */
export interface UseChatResult {
  /** 질문을 한 번이라도 보낸 대화 (브라우저 저장소) */
  conversations: Conversation[];
  /** 보고 있는 대화. 없으면 새 대화 화면 */
  currentId: string | undefined;
  /** 보고 있는 대화의 메시지 */
  messages: Message[];
  /** 답변을 받는 중인 대화. 요청은 한 번에 하나다 */
  activeId: string | undefined;
  /** 답변을 받는 중 (어느 대화든) */
  isBusy: boolean;
  /** 마지막 저장 결과 */
  saveResult: SaveResult;
  /** 지운 뒤 아직 실행 취소를 받는 대화들 (지운 순서) */
  recentlyDeleted: DeletedConversation[];
  /** 보고 있는 대화에 질문을 보낸다. 받는 중이거나 빈 질문이면 보내지 않고 false */
  send: (question: string) => boolean;
  /** 받는 중인 답변을 멈춘다 */
  stop: () => void;
  /** 새 대화 화면. 받던 답변은 원래 대화에서 계속 받는다 */
  newChat: () => void;
  /** 다른 대화를 연다 */
  select: (id: string) => void;
  /** 대화를 지운다. 받는 중인 대화는 지우지 않는다 */
  remove: (id: string) => void;
  /** 지운 대화 하나를 되돌린다. 실행 취소 시간이 지났으면 아무 일도 없다 */
  undoRemove: (id: string) => void;
}

/**
 * 대화 목록과 보내기 · 중지 · 대화 전환 · 삭제.
 * - 서버는 질문만 받아 질문마다 따로 답한다 (POST /query 본문은 {question} 뿐, 세션이 없다)
 * - 대화 목록은 화면이 보던 내용을 브라우저 저장소에만 남긴다
 */
export function useChat(): UseChatResult {
  const api = useApi();
  const storage = useStorage();
  const { history, historyRef, saveResult, updateHistory } = useChatHistory();
  const {
    recentlyDeleted,
    remove: removeConversation,
    undoRemove,
  } = useUndoDelete({ historyRef, updateHistory });
  // 답을 받는 요청. 받는 중인 대화(activeId)는 이 요청 상태에서 읽는다
  const ask = useMutation({
    mutationFn: ({ request, signal }: AskVariables) => api.query(request, signal),
    // 브라우저가 오프라인이라고 해도 멈추지 않고 network 오류로 끝낸다
    networkMode: "always",
  });
  // 중지할 요청. 같은 렌더 안에서 두 번 불려도 한 번만 보내도록 보내기 여부도 이것으로 본다
  const controllerRef = useRef<AbortController | null>(null);

  const currentId = history.currentId;
  const local = history.conversations.find((c) => c.id === currentId);
  const activeId = ask.isPending ? ask.variables.conversationId : undefined;

  useEffect(() => {
    saveCurrentId(storage, currentId);
  }, [storage, currentId]);

  function finish(conversationId: string, answerId: string, next: AnswerState): void {
    updateHistory(
      (h) => ({
        ...h,
        conversations: withAnswerState(h.conversations, conversationId, answerId, next, Date.now()),
      }),
      true,
    );
  }

  async function receive(
    conversationId: string,
    answerId: string,
    request: QueryRequest,
    controller: AbortController,
  ): Promise<void> {
    try {
      const response = await ask.mutateAsync({
        conversationId,
        request,
        signal: controller.signal,
      });
      if (response.status === "error") {
        logWarning(`서버가 오류로 답했다 (${response.errorCode ?? "-"})`, response, {
          requestId: response.requestId,
        });
      }
      finish(conversationId, answerId, {
        state: "done",
        answer: answerFromResponse(response),
      });
    } catch (e) {
      const code = e instanceof RequestError ? e.code : "bad_response";
      if (code === "aborted") {
        finish(conversationId, answerId, { state: "stopped" });
      } else {
        logWarning("질문 요청이 실패했다", e);
        finish(conversationId, answerId, { state: "failed", failure: code });
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }

  function send(question: string): boolean {
    const text = question.trim();
    if (text === "" || controllerRef.current !== null) {
      return false;
    }
    // 새 대화 화면이면 새 대화로 시작한다
    const id = currentId ?? newId();
    const existing = historyRef.current.conversations.find((c) => c.id === id);
    const answerId = newId();
    const conversation = withQuestion(existing, {
      conversationId: id,
      questionId: newId(),
      answerId,
      text,
      now: Date.now(),
    });
    // 답을 받는 도중 탭이 닫혀도 질문은 남도록 바로 저장한다
    updateHistory(
      (h) => ({
        currentId: id,
        conversations: [conversation, ...h.conversations.filter((c) => c.id !== id)],
      }),
      true,
    );
    const controller = new AbortController();
    controllerRef.current = controller;
    void receive(id, answerId, { question: text }, controller);
    return true;
  }

  function stop(): void {
    controllerRef.current?.abort();
  }

  function newChat(): void {
    updateHistory((h) => ({ ...h, currentId: undefined }));
  }

  // select · remove 는 memo 된 HistoryList 에 넘기므로 렌더마다 새로 만들지 않는다 (입력할 때마다 목록을 다시 그리지 않게)
  const select = useCallback(
    (id: string) => {
      if (id === historyRef.current.currentId) {
        return;
      }
      updateHistory((h) => ({ ...h, currentId: id }));
    },
    [historyRef, updateHistory],
  );

  const remove = useCallback(
    (id: string) => {
      if (id === activeId) {
        return;
      }
      removeConversation(id);
    },
    [activeId, removeConversation],
  );

  return {
    conversations: history.conversations,
    currentId,
    messages: local?.messages ?? NO_MESSAGES,
    activeId,
    isBusy: activeId !== undefined,
    saveResult,
    recentlyDeleted,
    send,
    stop,
    newChat,
    select,
    remove,
    undoRemove,
  };
}
