import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getLikedListIds,
  getUserIdByUsername,
  likeList,
  unlikeList,
  type ListLikeState,
} from '../api';

type UseListLikesOptions = {
  isAuthenticated: boolean;
  username: string | null;
  /** Se llama cuando el usuario intenta votar sin haber iniciado sesión. */
  onRequireLogin?: () => void;
};

/**
 * Gestiona los "me gusta" del usuario actual sobre listas de películas.
 *
 * Carga los ids de las listas que ya ha votado y expone `toggleLike`, que
 * devuelve el nuevo estado (liked/likeCount) para que cada página actualice
 * su propia copia de la lista.
 */
export function useListLikes({
  isAuthenticated,
  username,
  onRequireLogin,
}: UseListLikesOptions) {
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const userIdRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated || !username) {
      userIdRef.current = null;
      setLikedIds(new Set());
      return;
    }

    getUserIdByUsername(username)
      .then(async (userId) => {
        const liked = await getLikedListIds(userId);
        if (cancelled) return;
        userIdRef.current = userId;
        setLikedIds(new Set(liked));
      })
      .catch(() => {
        if (!cancelled) setLikedIds(new Set());
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, username]);

  const toggleLike = useCallback(
    async (listId: number): Promise<ListLikeState | null> => {
      if (!isAuthenticated || !username) {
        onRequireLogin?.();
        return null;
      }
      if (busyId != null) return null;

      setBusyId(listId);
      setError('');

      try {
        const userId =
          userIdRef.current ?? (await getUserIdByUsername(username));
        userIdRef.current = userId;

        const isLiked = likedIds.has(listId);
        const result = isLiked
          ? await unlikeList(userId, listId)
          : await likeList(userId, listId);

        setLikedIds((prev) => {
          const next = new Set(prev);
          if (result.liked) next.add(listId);
          else next.delete(listId);
          return next;
        });

        return result;
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : 'No se pudo actualizar el me gusta.',
        );
        return null;
      } finally {
        setBusyId(null);
      }
    },
    [busyId, isAuthenticated, likedIds, onRequireLogin, username],
  );

  return { likedIds, busyId, error, toggleLike };
}

export default useListLikes;
