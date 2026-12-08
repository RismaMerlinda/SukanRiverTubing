import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { PublicService } from '../services/api';

const RealtimeContext = createContext({
  status: 'connecting', // 'connected' | 'reconnecting' | 'polling'
  subscribe: () => () => {},
  broadcastLocal: () => {},
});

const CHANNEL_NAME = 'sukan_river_tubing_realtime';

export function RealtimeProvider({ children }) {
  const [status, setStatus] = useState('connecting');
  const subscribersRef = useRef(new Set());
  const cursorRef = useRef(0);
  const eventSourceRef = useRef(null);
  const pollTimerRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const channelRef = useRef(null);
  const handledIdsRef = useRef(new Set());
  const failCountRef = useRef(0);
  const hasOpenedRef = useRef(false);

  const notifySubscribers = useCallback((eventName, payload, eventId = null) => {
    if (eventId !== null && eventId !== undefined) {
      if (handledIdsRef.current.has(eventId)) return;
      handledIdsRef.current.add(eventId);
      if (handledIdsRef.current.size > 300) {
        const first = handledIdsRef.current.values().next().value;
        handledIdsRef.current.delete(first);
      }
      if (eventId > cursorRef.current) {
        cursorRef.current = eventId;
      }
    }

    subscribersRef.current.forEach((cb) => {
      try {
        cb(eventName, payload);
      } catch {
        // ignore subscriber errors
      }
    });
  }, []);

  const broadcastLocal = useCallback((eventName, payload) => {
    notifySubscribers(eventName, payload, null);
    if (channelRef.current) {
      try {
        channelRef.current.postMessage({ eventName, payload });
      } catch {
        // ignore BroadcastChannel failures
      }
    }
  }, [notifySubscribers]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const pollEvents = useCallback(async () => {
    try {
      const res = await PublicService.getRealtimeEvents(cursorRef.current);
      if (res.data?.success && res.data.data) {
        const { latest_id, events } = res.data.data;
        if (Array.isArray(events)) {
          events.forEach((ev) => notifySubscribers(ev.event, ev.payload, ev.id));
        }
        if (latest_id && latest_id > cursorRef.current) {
          cursorRef.current = latest_id;
        }
      }
    } catch {
      // keep polling on next interval
    }
  }, [notifySubscribers]);

  const startPollingFallback = useCallback(() => {
    if (pollTimerRef.current) return;
    setStatus('polling');
    pollEvents();
    pollTimerRef.current = setInterval(pollEvents, 3000);
  }, [pollEvents]);

  const connectSSE = useCallback(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      startPollingFallback();
      return;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    try {
      const es = new EventSource(`/api/realtime/stream?since=${cursorRef.current}`);
      eventSourceRef.current = es;

      const handleEventFrame = (e) => {
        try {
          const parsed = JSON.parse(e.data);
          notifySubscribers(parsed.event || e.type, parsed.payload || parsed, parsed.id || Number(e.lastEventId) || null);
        } catch {
          // ignore malformed event payload
        }
      };

      es.addEventListener('connected', (e) => {
        try {
          const parsed = JSON.parse(e.data);
          if (parsed.latest_id && parsed.latest_id > cursorRef.current) {
            cursorRef.current = parsed.latest_id;
          }
        } catch {
          // ignore
        }
        failCountRef.current = 0;
        hasOpenedRef.current = true;
        stopPolling();
        setStatus('connected');
      });

      ['schedule.capacity.updated', 'payment.updated', 'reservation.confirmed', 'reservation.expired'].forEach((evt) => {
        es.addEventListener(evt, (e) => {
          failCountRef.current = 0;
          hasOpenedRef.current = true;
          handleEventFrame(e);
        });
      });

      es.onopen = () => {
        failCountRef.current = 0;
        hasOpenedRef.current = true;
        stopPolling();
        setStatus('connected');
      };

      es.onerror = () => {
        // On single-worker dev servers, SSE closes gracefully and auto-reconnects (CONNECTING).
        // Only switch to polling fallback if offline, closed, or repeated failures occur.
        if (navigator.onLine && hasOpenedRef.current && es.readyState === EventSource.CONNECTING) {
          return;
        }
        failCountRef.current += 1;
        if (failCountRef.current >= 2 || es.readyState === EventSource.CLOSED || !navigator.onLine) {
          setStatus('reconnecting');
          startPollingFallback();
          if (es.readyState === EventSource.CLOSED) {
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = setTimeout(() => {
              connectSSE();
            }, 4000);
          }
        }
      };
    } catch {
      startPollingFallback();
    }
  }, [notifySubscribers, startPollingFallback, stopPolling]);

  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = bc;
      bc.onmessage = (msg) => {
        if (msg?.data?.eventName) {
          notifySubscribers(msg.data.eventName, msg.data.payload, null);
        }
      };
    }

    connectSSE();

    const handleOnline = () => {
      setStatus('reconnecting');
      pollEvents();
      connectSSE();
    };
    const handleOffline = () => {
      setStatus('reconnecting');
      startPollingFallback();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (eventSourceRef.current) eventSourceRef.current.close();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      stopPolling();
      if (channelRef.current) channelRef.current.close();
    };
  }, [connectSSE, notifySubscribers, pollEvents, startPollingFallback, stopPolling]);

  const subscribe = useCallback((callback) => {
    subscribersRef.current.add(callback);
    return () => {
      subscribersRef.current.delete(callback);
    };
  }, []);

  return (
    <RealtimeContext.Provider value={{ status, subscribe, broadcastLocal }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime(eventNames, handler) {
  const { status, subscribe, broadcastLocal } = useContext(RealtimeContext);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const eventKey = Array.isArray(eventNames) ? eventNames.join(',') : (eventNames || '*');

  useEffect(() => {
    if (!handlerRef.current) return undefined;
    const allowed = eventKey === '*' ? null : eventKey.split(',');
    return subscribe((eventName, payload) => {
      if (!allowed || allowed.includes(eventName)) {
        handlerRef.current(eventName, payload);
      }
    });
  }, [subscribe, eventKey]);

  return { status, broadcastLocal };
}
