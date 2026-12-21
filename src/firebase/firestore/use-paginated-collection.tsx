'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Query,
  getDocs,
  DocumentData,
  QueryDocumentSnapshot,
  limit as firestoreLimit,
  startAfter,
  query as firestoreQuery
} from 'firebase/firestore';
import { errorEmitter } from '../error-emitter';
import { FirestorePermissionError } from '../errors';

export function usePaginatedCollection<T = DocumentData>(baseQuery: Query<T> | null, pageSize: number = 20) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(Boolean(baseQuery));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<T> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    if (!baseQuery) {
      setData([]);
      setLastDoc(null);
      setHasMore(false);
      setError(null);
      setLoading(false);
      setLoadingMore(false);
      return;
    }

    let isMounted = true;
    // Reset pagination state whenever the query changes (filters, refresh...)
    setData([]);
    setLastDoc(null);
    setError(null);
    setHasMore(false);
    setLoading(true);
    setLoadingMore(false);

    const q = firestoreQuery(baseQuery, firestoreLimit(pageSize));

    getDocs(q).then((snapshot) => {
      if (!isMounted || requestIdRef.current !== requestId) return;
      const docs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as T));
      setData(docs);
      setHasMore(snapshot.docs.length === pageSize);
      setLastDoc(snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null);
      setLoading(false);
    }).catch((err: unknown) => {
      if (!isMounted || requestIdRef.current !== requestId) return;
      const code = typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
      if (code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: 'collection',
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      setError(err instanceof Error ? err : new Error('Failed to load collection'));
      setData([]);
      setLastDoc(null);
      setHasMore(false);
      setLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [baseQuery, pageSize]);

  const loadMore = useCallback(async () => {
    if (!baseQuery || !hasMore || loadingMore || !lastDoc) return;
    const requestId = requestIdRef.current;

    setLoadingMore(true);

    try {
      const nextQuery = firestoreQuery(baseQuery, startAfter(lastDoc), firestoreLimit(pageSize));
      const snapshot = await getDocs(nextQuery);
      if (requestIdRef.current !== requestId) return;

      const newDocs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as T));
      setData(prev => {
        const seen = new Set(
          prev.map(item => (item as { id?: string } | null)?.id).filter(Boolean)
        );
        const uniqueNew = newDocs.filter(item => {
          const id = (item as { id?: string } | null)?.id;
          if (!id) return true;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        return [...prev, ...uniqueNew];
      });

      setHasMore(snapshot.docs.length === pageSize);
      if (snapshot.docs.length > 0) {
        setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
      }
    } catch (err: unknown) {
      if (requestIdRef.current !== requestId) return;
      const code = typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
      if (code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: 'collection',
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      setError(err instanceof Error ? err : new Error('Failed to load more'));
    } finally {
      if (requestIdRef.current === requestId) {
        setLoadingMore(false);
      }
    }
  }, [baseQuery, hasMore, loadingMore, lastDoc, pageSize]);

  if (!baseQuery) {
    return { data: [], loading: false, loadingMore: false, error: null, hasMore: false, loadMore: async () => {} };
  }

  return { data, loading, loadingMore, error, hasMore, loadMore };
}
