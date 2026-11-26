import { useEffect, useMemo, useState } from "react";
import {
  getLikedListIds,
  getListsOrderedByLikes,
  getUserIdByUsername,
  getUsers,
  likeList,
  unlikeList,
  type MovieList,
  type UserBasic,
} from "../api";
import { Link, useLocation } from "../router";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { BackLink } from "../components/BackLink";
import { PublicListCard } from "../components/PublicListCard";
import { useAuthFlow } from "../components/AuthFlow";
import { Loading, ErrorState } from "../components/Spinner";
import Button from "../components/Button";

const PAGE_SIZE = 12;

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function UserResultCard({ user }: { user: UserBasic }) {
  return (
    <Link
      to={`/users/${user.id}`}
      className="group flex items-center gap-3 rounded-2xl border border-line/10 bg-surface px-4 py-3 transition-all hover:-translate-y-0.5 hover:border-line/20 hover:shadow-md"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-sm font-semibold text-white">
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.username}
            className="h-full w-full object-cover"
          />
        ) : (
          initials(user.username)
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-heading text-sm font-semibold text-ink group-hover:text-accent">
          {user.username}
        </span>
        <span className="block text-xs text-faint">Ver perfil</span>
      </span>
      <span
        aria-hidden="true"
        className="text-faint transition-colors group-hover:text-accent"
      >
        →
      </span>
    </Link>
  );
}

export function Social() {
  const auth = useAuthFlow();
  const location = useLocation();

  // El buscador del navbar navega a /social?user=<nombre>.
  const searchTerm = useMemo(() => {
    const params = new URLSearchParams(location.split("?")[1] || "");
    return (params.get("user") || "").trim();
  }, [location]);
  const isUserSearch = searchTerm.length > 0;

  const [lists, setLists] = useState<MovieList[]>([]);
  const [users, setUsers] = useState<UserBasic[]>([]);
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [likeBusyId, setLikeBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Estados de paginación (listas y usuarios comparten página actual).
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  // Permite reintentar la última carga desde el estado de error.
  const [reloadKey, setReloadKey] = useState(0);

  // Al cambiar la búsqueda volvemos a la primera página.
  useEffect(() => {
    setPage(0);
  }, [searchTerm]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        if (isUserSearch) {
          const res = await getUsers(
            { page, size: PAGE_SIZE, sort: ["username,asc"] },
            searchTerm,
          );
          if (cancelled) return;
          setUsers(res.content || []);
          setTotalPages(Math.max(1, res.totalPages || 1));
          return;
        }

        const res = await getListsOrderedByLikes(page, PAGE_SIZE);
        if (cancelled) return;
        setLists(res.content || []);
        setTotalPages(Math.max(1, res.totalPages || 1));

        if (auth.isAuthenticated && auth.username) {
          const userId = await getUserIdByUsername(auth.username);
          if (cancelled) return;
          setCurrentUserId(userId);
          const liked = await getLikedListIds(userId);
          if (cancelled) return;
          setLikedIds(new Set(liked));
        } else {
          setCurrentUserId(null);
          setLikedIds(new Set());
        }
      } catch (e) {
        if (cancelled) return;
        setError(
          e instanceof Error
            ? e.message
            : isUserSearch
              ? "No se pudieron buscar los usuarios."
              : "No se pudieron cargar las listas.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [
    page,
    isUserSearch,
    searchTerm,
    auth.isAuthenticated,
    auth.username,
    reloadKey,
  ]);

  const goToPage = (p: number) => {
    if (p < 0 || p >= totalPages) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleLike = async (list: MovieList) => {
    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }
    if (likeBusyId != null) return;

    setLikeBusyId(list.id);
    try {
      const userId =
        currentUserId ?? (await getUserIdByUsername(auth.username));
      if (currentUserId == null) setCurrentUserId(userId);

      const isLiked = likedIds.has(list.id);
      const result = isLiked
        ? await unlikeList(userId, list.id)
        : await likeList(userId, list.id);

      setLikedIds((prev) => {
        const next = new Set(prev);
        if (result.liked) next.add(list.id);
        else next.delete(list.id);
        return next;
      });

      setLists((prev) =>
        prev
          .map((item) =>
            item.id === list.id
              ? { ...item, likeCount: result.likeCount }
              : item,
          )
          .sort(
            (a, b) => (b.likeCount ?? 0) - (a.likeCount ?? 0) || a.id - b.id,
          ),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar el me gusta.",
      );
    } finally {
      setLikeBusyId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onLogin={auth.openLogin} onRegister={auth.openRegister} />
      <section className="page-container flex-1 py-12 sm:py-16">
        <div className="mb-8">
          <BackLink to="/">Volver al inicio</BackLink>
        </div>
        <div className="mb-10 lg:mb-12">
          <div>
            <span className="eyebrow mb-4">Comunidad</span>
            <h1 className="display-title">
              {isUserSearch ? "Usuarios" : "Social"}
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted">
              {isUserSearch ? (
                <>
                  Resultados para{" "}
                  <strong className="font-semibold text-ink">
                    «{searchTerm}»
                  </strong>
                  . Abre un perfil para ver sus listas y reseñas.
                </>
              ) : (
                "Descubre listas de películas creadas por la comunidad y guarda las que te inspiren."
              )}
            </p>
          </div>
        </div>

        {!isUserSearch && (
          <div className="mb-8 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path d="M3 6h18M3 12h12M3 18h6" />
            </svg>
            Ordenadas por popularidad
          </div>
        )}

        {loading ? (
          <Loading
            message={
              isUserSearch ? "Buscando usuarios..." : "Cargando listas..."
            }
          />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : isUserSearch ? (
          users.length === 0 ? (
            <div className="surface py-20 text-center">
              <p className="text-base text-muted">
                No se encontraron usuarios para «{searchTerm}».
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {users.map((user) => (
                  <UserResultCard key={user.id} user={user} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-12 flex items-center justify-center gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => goToPage(page - 1)}
                    disabled={page === 0}
                  >
                    Anterior
                  </Button>
                  <span className="rounded-full border border-line/10 bg-surface px-4 py-1.5 text-xs font-medium text-muted">
                    Página {page + 1} de {totalPages}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => goToPage(page + 1)}
                    disabled={page === totalPages - 1}
                  >
                    Siguiente
                  </Button>
                </div>
              )}
            </>
          )
        ) : lists.length === 0 ? (
          <div className="surface py-20 text-center">
            <p className="text-base text-muted">
              No hay listas disponibles aún.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {lists.map((list) => (
                <PublicListCard
                  key={list.id}
                  list={list}
                  liked={likedIds.has(list.id)}
                  likeBusy={likeBusyId === list.id}
                  onToggleLike={() => toggleLike(list)}
                />
              ))}
            </div>

            {/* Paginación */}
            {totalPages > 1 && (
              <div className="mt-12 flex items-center justify-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => goToPage(page - 1)}
                  disabled={page === 0}
                >
                  Anterior
                </Button>
                <span className="rounded-full border border-line/10 bg-surface px-4 py-1.5 text-xs font-medium text-muted">
                  Página {page + 1} de {totalPages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => goToPage(page + 1)}
                  disabled={page === totalPages - 1}
                >
                  Siguiente
                </Button>
              </div>
            )}
          </>
        )}
      </section>
      <Footer />
      {auth.modals}
    </div>
  );
}

export default Social;
