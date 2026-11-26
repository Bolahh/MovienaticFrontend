import { useEffect, useState } from 'react';
import { Link, useParams } from '../router';
import {
  getListMovies,
  getLists,
  getUserDetail,
  type MovieSummary,
  type UserDetail,
  type UserMovieList,
} from '../api';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { BackLink } from '../components/BackLink';
import { useAuthFlow } from '../components/AuthFlow';
import { Loading, ErrorState } from '../components/Spinner';
import { MovieCard } from '../components/MovieCard';
import Button from '../components/Button';
import { useListLikes } from '../lib/useListLikes';

export function ListDetailPage() {
  const { userId, listId } = useParams();
  const auth = useAuthFlow();

  const profileId = userId ? Number(userId) : null;
  const numericListId = listId ? Number(listId) : null;

  const {
    likedIds,
    busyId: likeBusyId,
    error: likeError,
    toggleLike,
  } = useListLikes({
    isAuthenticated: auth.isAuthenticated,
    username: auth.username,
    onRequireLogin: auth.openLogin,
  });

  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [list, setList] = useState<UserMovieList | null>(null);
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const size = 20;

  const load = async () => {
    if (
      profileId == null ||
      numericListId == null ||
      !Number.isFinite(profileId) ||
      !Number.isFinite(numericListId)
    ) {
      setError('La lista indicada no existe.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [userDetail, userLists, listMovies] = await Promise.all([
        getUserDetail(profileId),
        getLists(profileId),
        getListMovies(profileId, numericListId, { page, size }),
      ]);

      const match = (userLists ?? []).find(
        (item) => item.id === numericListId
      );

      if (!match) {
        setError('La lista indicada no existe o ya no está disponible.');
        setDetail(null);
        setList(null);
        setMovies([]);
        return;
      }

      setDetail(userDetail);
      setList(match);
      setMovies(listMovies.content ?? []);
      setTotalPages(listMovies.totalPages || 1);
      setTotalElements(listMovies.totalElements || 0);
    } catch (e) {
      const status = (e as { status?: number }).status;
      setError(
        status === 401
          ? 'No se pudo cargar la lista.'
          : e instanceof Error
            ? e.message
            : 'No se pudo cargar la lista.',
      );
      setDetail(null);
      setList(null);
      setMovies([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
  }, [profileId, numericListId]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, numericListId, page]);

  const handleToggleLike = async () => {
    if (!list) return;
    const result = await toggleLike(list.id);
    if (!result) return;
    setList((prev) =>
      prev ? { ...prev, likeCount: result.likeCount } : prev,
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onLogin={auth.openLogin} onRegister={auth.openRegister} />

      <main className="page-container flex-1 py-10 sm:py-14">
        <BackLink
          to={profileId ? `/users/${profileId}` : '/profile'}
          back
          className="mb-7"
        >
          Volver
        </BackLink>

        {loading ? (
          <Loading message="Cargando lista..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : list ? (
          <>
            <header className="surface p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="eyebrow mb-2.5">Lista de películas</span>
                  <h1 className="font-heading text-3xl font-extrabold tracking-tight text-ink">
                    {list.name}
                  </h1>
                </div>

                <button
                  type="button"
                  onClick={handleToggleLike}
                  disabled={likeBusyId === list.id}
                  aria-pressed={likedIds.has(list.id)}
                  aria-label={
                    likedIds.has(list.id)
                      ? 'Quitar me gusta'
                      : 'Me gusta'
                  }
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60 ${
                    likedIds.has(list.id)
                      ? 'bg-accent text-white'
                      : 'bg-accent-soft text-accent hover:bg-accent/15'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill={
                      likedIds.has(list.id) ? 'currentColor' : 'none'
                    }
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M12 21s-7.5-4.6-9.6-9.1C.8 8.6 2.4 5 5.8 5c2 0 3.4 1.1 4.2 2.4.4.6.6 1.2.6 1.2h2.8s.2-.6.6-1.2C14.8 6.1 16.2 5 18.2 5c3.4 0 5 3.6 3.4 6.9C19.5 16.4 12 21 12 21Z" />
                  </svg>
                  {list.likeCount ?? 0}
                </button>
              </div>

              {likeError && (
                <p className="mt-3 text-sm text-red-600">{likeError}</p>
              )}
              {list.description && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
                  {list.description}
                </p>
              )}
              <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-faint">
                <span>
                  {list.movieCount}{' '}
                  {list.movieCount === 1 ? 'película' : 'películas'}
                </span>
                {detail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Creada por{' '}
                      <Link
                        to={`/users/${detail.id}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {detail.username}
                      </Link>
                    </span>
                  </>
                )}
              </p>
            </header>

            <section className="mt-10">
              {totalElements === 0 ? (
                <p className="rounded-2xl border border-dashed border-line/10 bg-surface/60 px-5 py-10 text-sm text-faint">
                  Esta lista todavía está vacía.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                  {movies.map((movie) => (
                    <MovieCard
                      key={movie.id}
                      id={movie.id}
                      title={movie.title}
                      releaseYear={movie.releaseYear}
                      averageRating={movie.averageRating}
                      posterURL={movie.posterURL}
                      to={`/movies/${movie.id}`}
                    />
                  ))}
                </div>
              )}

              {totalPages > 1 && (
                <div className="mt-12 flex items-center justify-center gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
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
                    onClick={() =>
                      setPage((current) => Math.min(totalPages - 1, current + 1))
                    }
                    disabled={page >= totalPages - 1}
                  >
                    Siguiente
                  </Button>
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>

      <Footer />
      {auth.modals}
    </div>
  );
}

export default ListDetailPage;
