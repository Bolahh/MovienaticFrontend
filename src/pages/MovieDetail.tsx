import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link, useParams } from "../router";
import {
  addFavourite,
  addMovieToList,
  addPending,
  addReview,
  deleteReview,
  dislikeReview,
  getLists,
  getMovieDetail,
  getMovieReviews,
  getReviewVotes,
  getUserIdByUsername,
  isFavourite as checkFavourite,
  isPending as checkPending,
  likeReview,
  removeFavourite,
  removePending,
  updateReview,
  type MovieDetail,
  type Review,
  type UserMovieList,
} from "../api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { BackLink } from "../components/BackLink";
import { useAuthFlow } from "../components/AuthFlow";
import { Loading, ErrorState } from "../components/Spinner";
import { Select } from "../components/Select";
import Button from "../components/Button";

function StarIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.6l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.4l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.6z" />
    </svg>
  );
}

function RatingStars({
  value,
  size = "md",
}: {
  value: number;
  size?: "sm" | "md";
}) {
  const dimension = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${value.toFixed(1)} de 5 estrellas`}
    >
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, value - index));

        return (
          <span key={index} className={`relative inline-block ${dimension}`}>
            <StarIcon className={`absolute inset-0 ${dimension} text-ink/10`} />
            <span
              className="absolute inset-0 overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <StarIcon className={`${dimension} text-accent`} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

function RatingPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value;

  return (
    <div
      role="radiogroup"
      aria-label="Tu valoración"
      className="flex items-center gap-1"
      onMouseLeave={() => setHover(null)}
    >
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, display - index));

        return (
          <span key={index} className="relative h-9 w-9">
            <StarIcon className="absolute inset-0 h-9 w-9 text-ink/10" />
            <span
              className="absolute inset-0 overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <StarIcon className="h-9 w-9 text-accent" />
            </span>

            <button
              type="button"
              onClick={() => onChange(index + 0.5)}
              onMouseEnter={() => setHover(index + 0.5)}
              aria-label={`${index + 0.5} estrellas`}
              aria-pressed={value === index + 0.5}
              className="absolute inset-y-0 left-0 w-1/2 rounded-l focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <button
              type="button"
              onClick={() => onChange(index + 1)}
              onMouseEnter={() => setHover(index + 1)}
              aria-label={`${index + 1} estrellas`}
              aria-pressed={value === index + 1}
              className="absolute inset-y-0 right-0 w-1/2 rounded-r focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </span>
        );
      })}
      <span className="ml-2 text-sm font-semibold tabular-nums text-accent">
        {value.toFixed(1)}
      </span>
    </div>
  );
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function ThumbIcon({
  type,
  className = "",
}: {
  type: "like" | "dislike";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {type === "like" ? (
        <>
          <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Z" />
          <path d="M7 10l4.2-7.2a1.8 1.8 0 0 1 3.2 1.1V9h4.4a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.6 20H7" />
        </>
      ) : (
        <>
          <path d="M7 14V3H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3Z" />
          <path d="M7 14l4.2 7.2a1.8 1.8 0 0 0 3.2-1.1V15h4.4a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.6 4H7" />
        </>
      )}
    </svg>
  );
}

export function MovieDetailPage() {
  const { movieId } = useParams();
  const auth = useAuthFlow();
  const id = Number(movieId);

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Formulario de reseña (crear o editar la propia)
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewContent, setReviewContent] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewDeleting, setReviewDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  // Casilla opcional del formulario para marcar la película como favorita.
  const [markAsFavourite, setMarkAsFavourite] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [votes, setVotes] = useState<Record<number, boolean>>({});
  const [votingReviewId, setVotingReviewId] = useState<number | null>(null);
  const lastPrefilledReviewId = useRef<number | null>(null);

  // Estado de la película en las listas del usuario actual.
  const [isFavourite, setIsFavourite] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [favouriteBusy, setFavouriteBusy] = useState(false);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [collectionError, setCollectionError] = useState("");

  // Añadir esta película a una de las listas del usuario.
  const [userLists, setUserLists] = useState<UserMovieList[]>([]);
  const [selectedListId, setSelectedListId] = useState("");
  const [confirmListAdd, setConfirmListAdd] = useState(false);
  const [listAddBusy, setListAddBusy] = useState(false);
  const [listAddError, setListAddError] = useState("");
  const [listAddSuccess, setListAddSuccess] = useState("");

  const load = useCallback(async () => {
    if (!Number.isFinite(id) || id <= 0) {
      setError("Película no encontrada.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [detail, movieReviews] = await Promise.all([
        getMovieDetail(id),
        getMovieReviews(id).catch(() => [] as Review[]),
      ]);
      setMovie(detail);
      setReviews(movieReviews);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "No se pudo cargar la película.";
      setMovie(null);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Resolvemos el id del usuario autenticado para saber si ya tiene reseña.
  useEffect(() => {
    let cancelled = false;

    if (!auth.isAuthenticated || !auth.username) {
      setCurrentUserId(null);
      return;
    }

    getUserIdByUsername(auth.username)
      .then((userId) => {
        if (!cancelled) setCurrentUserId(userId);
      })
      .catch(() => {
        if (!cancelled) setCurrentUserId(null);
      });

    return () => {
      cancelled = true;
    };
  }, [auth.isAuthenticated, auth.username]);

  // Votos del usuario actual en esta película, para pintar like/dislike activos.
  useEffect(() => {
    let cancelled = false;

    if (currentUserId == null) {
      setVotes({});
      return;
    }

    getReviewVotes(currentUserId, id)
      .then((list) => {
        if (cancelled) return;
        setVotes(
          Object.fromEntries(list.map((vote) => [vote.reviewId, vote.isLike])),
        );
      })
      .catch(() => {
        if (!cancelled) setVotes({});
      });

    return () => {
      cancelled = true;
    };
  }, [currentUserId, id]);

  // Cargamos si la película ya está en favoritas y pendientes del usuario.
  useEffect(() => {
    let cancelled = false;

    if (currentUserId == null) {
      setIsFavourite(false);
      setIsPending(false);
      return;
    }

    Promise.all([
      checkFavourite(currentUserId, id),
      checkPending(currentUserId, id),
    ])
      .then(([favourite, pending]) => {
        if (cancelled) return;
        setIsFavourite(favourite);
        setIsPending(pending);
      })
      .catch(() => {
        if (cancelled) return;
        setIsFavourite(false);
        setIsPending(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUserId, id]);

  const listOptions = useMemo(
    () => [
      { value: "", label: "Elige una lista…" },
      ...userLists.map((list) => ({
        value: String(list.id),
        label: list.name,
      })),
    ],
    [userLists],
  );
  // Listas propias del usuario para el desplegable "Añadir a lista".
  useEffect(() => {
    let cancelled = false;

    if (currentUserId == null) {
      setUserLists([]);
      setSelectedListId("");
      return;
    }

    getLists(currentUserId)
      .then((lists) => {
        if (!cancelled) setUserLists(lists);
      })
      .catch(() => {
        if (!cancelled) setUserLists([]);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // La reseña del usuario actual, si existe.
  const myReview = useMemo(
    () =>
      currentUserId != null
        ? (reviews.find((review) => review.userId === currentUserId) ?? null)
        : null,
    [reviews, currentUserId],
  );

  // Rellenamos el formulario con la reseña existente (o lo limpiamos si no hay).
  // Solo lo hacemos cuando cambia la reseña propia, para no pisar lo que escribe.
  useEffect(() => {
    const reviewId = myReview?.id ?? null;
    if (reviewId === lastPrefilledReviewId.current) return;

    lastPrefilledReviewId.current = reviewId;
    setConfirmDelete(false);

    if (myReview) {
      setReviewRating(myReview.rating);
      setReviewContent(myReview.content);
    } else {
      setReviewRating(0);
      setReviewContent("");
    }
  }, [myReview]);

  const handleReviewSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }

    const content = reviewContent.trim();
    if (reviewRating < 0.5) {
      setReviewError("Selecciona una valoración de al menos media estrella.");
      return;
    }
    if (!content) {
      setReviewError("Escribe el texto de tu reseña.");
      return;
    }

    setReviewSubmitting(true);
    setReviewError("");
    setReviewSuccess("");
    setConfirmDelete(false);

    try {
      const userId =
        currentUserId ?? (await getUserIdByUsername(auth.username));

      let successMessage = "";
      let createdReview: Review | null = null;

      if (myReview?.id != null) {
        await updateReview(userId, myReview.id, {
          content,
          rating: reviewRating,
        });
        successMessage = "Reseña actualizada correctamente.";
      } else {
        createdReview = await addReview(userId, {
          movieId: id,
          content,
          rating: reviewRating,
        });
        successMessage = "Reseña publicada correctamente.";

        // Actualización optimista: la media y el número de valoraciones cambian
        // al instante, sin esperar al refresco de la ficha.
        setMovie((prev) => {
          if (!prev) return prev;
          const baseCount = prev.numberOfRatings ?? reviews.length;
          const baseAverage =
            prev.averageRating ??
            (reviews.length
              ? reviews.reduce((sum, review) => sum + review.rating, 0) /
                reviews.length
              : 0);
          const nextCount = baseCount + 1;
          const nextAverage =
            baseCount > 0
              ? (baseAverage * baseCount + reviewRating) / nextCount
              : reviewRating;
          return {
            ...prev,
            averageRating: nextAverage,
            numberOfRatings: nextCount,
          };
        });
      }

      // Al guardar una reseña, la película deja de estar pendiente.
      const extraMessages: string[] = [];
      if (isPending) {
        try {
          await removePending(userId, id);
          setIsPending(false);
          extraMessages.push("La película se ha quitado de pendientes.");
        } catch {
          setReviewError(
            "La reseña se guardó, pero no se pudo quitar la película de pendientes.",
          );
        }
      }

      // Si el usuario marcó la casilla, la añadimos a favoritas.
      if (markAsFavourite && !isFavourite) {
        try {
          await addFavourite(userId, id);
          setIsFavourite(true);
          extraMessages.push("La película se ha añadido a favoritas.");
        } catch (e) {
          setReviewError(
            e instanceof Error
              ? `La reseña se guardó, pero no se pudo añadir a favoritas: ${e.message}`
              : "La reseña se guardó, pero no se pudo añadir a favoritas.",
          );
        }
      }

      setMarkAsFavourite(false);
      setReviewSuccess(
        extraMessages.length
          ? `${successMessage} ${extraMessages.join(" ")}`
          : successMessage,
      );

      // La reseña nueva ya viene en el cuerpo del POST, así que la añadimos al
      // estado sin pedir otra vez la lista de reseñas. En una edición sí
      // refrescamos la ficha para recalcular la media con los datos del backend.
      if (createdReview !== null) {
        const review = createdReview;
        setReviews((prev) =>
          prev.some((item) => item.id === review.id)
            ? prev
            : [...prev, review],
        );
      } else {
        const [detail, movieReviews] = await Promise.all([
          getMovieDetail(id),
          getMovieReviews(id),
        ]);
        setMovie(detail);
        setReviews(movieReviews);
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      setReviewError(
        status === 409
          ? "Ya has escrito una reseña para esta película."
          : status === 401
            ? "Tu sesión ha caducado. Vuelve a iniciar sesión y prueba de nuevo."
            : status === 403
              ? "No puedes modificar una reseña que no es tuya."
              : status === 404
                ? "La reseña ya no existe. Recarga la página."
                : e instanceof Error
                  ? e.message
                  : "No se pudo guardar la reseña.",
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleReviewDelete = async () => {
    if (
      !auth.isAuthenticated ||
      currentUserId == null ||
      myReview?.id == null
    ) {
      return;
    }

    const reviewId = myReview.id;

    setReviewDeleting(true);
    setReviewError("");
    setReviewSuccess("");
    setConfirmDelete(false);

    try {
      await deleteReview(currentUserId, reviewId);

      setReviews((prev) => prev.filter((review) => review.id !== reviewId));
      setReviewSuccess("Reseña eliminada correctamente.");

      const [detail, movieReviews] = await Promise.all([
        getMovieDetail(id),
        getMovieReviews(id),
      ]);
      setMovie(detail);
      setReviews(movieReviews);
    } catch (e) {
      const status = (e as { status?: number }).status;
      setReviewError(
        status === 401
          ? "Tu sesión ha caducado. Vuelve a iniciar sesión y prueba de nuevo."
          : e instanceof Error
            ? e.message
            : "No se pudo borrar la reseña.",
      );
    } finally {
      setReviewDeleting(false);
    }
  };

  const handleVote = async (reviewId: number, type: "like" | "dislike") => {
    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }
    if (votingReviewId != null) return;

    const isLike = type === "like";
    const previousVote = votes[reviewId];
    const previousReviews = reviews;

    // Actualización optimista del contador y del estado del botón.
    setVotes((prev) => {
      const next = { ...prev };
      if (previousVote === isLike) delete next[reviewId];
      else next[reviewId] = isLike;
      return next;
    });
    setReviews((prev) =>
      prev.map((review) => {
        if (review.id !== reviewId) return review;

        let likes = review.likes;
        let dislikes = review.dislikes;

        if (previousVote === true) likes -= 1;
        if (previousVote === false) dislikes -= 1;
        if (previousVote !== isLike) {
          if (isLike) likes += 1;
          else dislikes += 1;
        }

        return {
          ...review,
          likes: Math.max(0, likes),
          dislikes: Math.max(0, dislikes),
        };
      }),
    );

    setVotingReviewId(reviewId);
    setReviewError("");
    setReviewSuccess("");

    try {
      const userId =
        currentUserId ?? (await getUserIdByUsername(auth.username));

      if (isLike) await likeReview(userId, reviewId);
      else await dislikeReview(userId, reviewId);

      // Reconciliamos con los datos reales del backend.
      const [movieReviews, voteList] = await Promise.all([
        getMovieReviews(id),
        getReviewVotes(userId, id),
      ]);
      setReviews(movieReviews);
      setVotes(
        Object.fromEntries(
          voteList.map((vote) => [vote.reviewId, vote.isLike]),
        ),
      );
    } catch (e) {
      // Deshacemos la actualización optimista.
      setReviews(previousReviews);
      setVotes((prev) => {
        const next = { ...prev };
        if (previousVote === undefined) delete next[reviewId];
        else next[reviewId] = previousVote;
        return next;
      });
      setReviewError(
        e instanceof Error ? e.message : "No se pudo registrar tu voto.",
      );
    } finally {
      setVotingReviewId(null);
    }
  };

  const toggleFavourite = async () => {
    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }
    if (favouriteBusy) return;

    setFavouriteBusy(true);
    setCollectionError("");

    try {
      const userId =
        currentUserId ?? (await getUserIdByUsername(auth.username));

      if (isFavourite) await removeFavourite(userId, id);
      else await addFavourite(userId, id);

      setIsFavourite(!isFavourite);
    } catch (e) {
      setCollectionError(
        e instanceof Error ? e.message : "No se pudo actualizar tus favoritas.",
      );
    } finally {
      setFavouriteBusy(false);
    }
  };

  const togglePending = async () => {
    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }
    if (pendingBusy) return;

    setPendingBusy(true);
    setCollectionError("");

    try {
      const userId =
        currentUserId ?? (await getUserIdByUsername(auth.username));

      if (isPending) await removePending(userId, id);
      else await addPending(userId, id);

      setIsPending(!isPending);
    } catch (e) {
      setCollectionError(
        e instanceof Error
          ? e.message
          : "No se pudo actualizar tus pendientes.",
      );
    } finally {
      setPendingBusy(false);
    }
  };

  const selectedList =
    userLists.find((list) => String(list.id) === selectedListId) ?? null;

  const handleAskAddToList = () => {
    if (!auth.isAuthenticated || !auth.username) {
      auth.openLogin();
      return;
    }
    if (!selectedList) {
      setListAddError("Elige una lista.");
      return;
    }
    setListAddError("");
    setListAddSuccess("");
    setConfirmListAdd(true);
  };

  const handleConfirmAddToList = async () => {
    if (!selectedList || currentUserId == null) return;

    setListAddBusy(true);
    setListAddError("");
    setListAddSuccess("");

    try {
      await addMovieToList(currentUserId, selectedList.id, id);
      setListAddSuccess(`Película añadida a «${selectedList.name}».`);
      setConfirmListAdd(false);
    } catch (e) {
      setListAddError(
        e instanceof Error ? e.message : "No se pudo añadir a la lista.",
      );
    } finally {
      setListAddBusy(false);
    }
  };

  const poster =
    movie?.posterURL ||
    "https://picsum.photos/seed/movienatic-fallback/400/600";
  const genres = (movie?.genres ?? []).filter((genre) => genre?.name);
  const casting = movie?.casting ?? [];
  const averageRating = movie?.averageRating;

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onLogin={auth.openLogin} onRegister={auth.openRegister} />

      <main className="page-container flex-1 py-10 sm:py-14">
        <BackLink to="/movies" back className="mb-7">
          Volver
        </BackLink>

        {loading ? (
          <Loading message="Cargando película..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : movie ? (
          <>
            {/* Ficha principal */}
            <section className="relative isolate overflow-hidden rounded-[2rem] border border-line/10 bg-surface shadow-[0_40px_90px_-60px_rgba(16,12,30,0.55)]">
              {/* Póster desenfocado como atmósfera */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10"
              >
                <img
                  src={poster}
                  alt=""
                  className="h-full w-full scale-110 object-cover opacity-30 blur-3xl"
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-surface/85 via-surface/92 to-surface-2/95"
              />

              <div className="relative flex flex-col gap-8 p-6 sm:p-9 md:flex-row md:gap-10 lg:p-10">
                <div className="mx-auto w-44 shrink-0 self-start overflow-hidden rounded-2xl bg-ink/5 shadow-[0_30px_60px_-30px_rgba(16,12,30,0.7)] ring-1 ring-line/10 sm:w-52 md:mx-0 md:w-60 lg:w-64">
                  <div className="relative aspect-[2/3] bg-gradient-to-br from-[#241d38] via-[#191524] to-[#12212e]">
                    <img
                      src={poster}
                      alt={`Póster de ${movie.title}`}
                      onError={(event) => {
                        event.currentTarget.style.visibility = "hidden";
                      }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <span className="eyebrow mb-4">Ficha de película</span>
                  <h1 className="font-heading text-3xl font-extrabold leading-[1.06] tracking-[-0.03em] text-ink sm:text-4xl lg:text-5xl">
                    {movie.title}
                  </h1>

                  <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2.5 text-sm text-muted">
                    {movie.releaseYear != null && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-line/10 bg-surface/80 px-3 py-1 font-medium text-muted backdrop-blur-sm">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        >
                          <rect x="3" y="5" width="18" height="16" rx="2" />
                          <path d="M8 3v4M16 3v4M3 10h18" />
                        </svg>
                        {movie.releaseYear}
                      </span>
                    )}

                    {averageRating != null && (
                      <span className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 font-semibold text-white">
                        <StarIcon className="h-3.5 w-3.5 text-[#c4b5fd]" />
                        {averageRating.toFixed(1)}
                        {movie.numberOfRatings != null &&
                          movie.numberOfRatings > 0 && (
                            <span className="font-normal text-white/60">
                              ({movie.numberOfRatings}{" "}
                              {movie.numberOfRatings === 1
                                ? "valoración"
                                : "valoraciones"}
                              )
                            </span>
                          )}
                      </span>
                    )}

                    <RatingStars value={averageRating ?? 0} />
                  </div>

                  {genres.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {genres.map((genre) => (
                        <span
                          key={genre.id ?? genre.name}
                          className="rounded-full border border-accent/20 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent"
                        >
                          {genre.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant={isFavourite ? "primary" : "secondary"}
                      size="sm"
                      onClick={toggleFavourite}
                      disabled={favouriteBusy}
                      aria-pressed={isFavourite}
                    >
                      <StarIcon
                        className={`h-4 w-4 ${
                          isFavourite ? "text-[#c4b5fd]" : "text-accent"
                        }`}
                      />
                      {favouriteBusy
                        ? "Guardando…"
                        : isFavourite
                          ? "En favoritas"
                          : "Añadir a favoritas"}
                    </Button>

                    <Button
                      type="button"
                      variant={isPending ? "primary" : "secondary"}
                      size="sm"
                      onClick={togglePending}
                      disabled={pendingBusy}
                      aria-pressed={isPending}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      {pendingBusy
                        ? "Guardando…"
                        : isPending
                          ? "En pendientes"
                          : "Añadir a pendientes"}
                    </Button>
                  </div>

                  {/* Añadir la película a una lista propia */}
                  <div className="mt-4">
                    {!auth.isAuthenticated ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={auth.openLogin}
                      >
                        Añadir a una lista
                      </Button>
                    ) : userLists.length === 0 ? (
                      <p className="text-xs text-faint">
                        Todavía no tienes listas.{" "}
                        <Link
                          to="/myLists"
                          className="font-semibold text-accent hover:underline"
                        >
                          Crea una lista
                        </Link>{" "}
                        para guardar esta película.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="w-60 max-w-full">
                          <Select
                            ariaLabel="Elegir lista"
                            value={selectedListId}
                            onChange={(value) => {
                              setSelectedListId(value);
                              setConfirmListAdd(false);
                              setListAddError("");
                              setListAddSuccess("");
                            }}
                            options={listOptions}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleAskAddToList}
                          disabled={!selectedListId || listAddBusy}
                        >
                          Añadir a lista
                        </Button>
                      </div>
                    )}

                    {confirmListAdd && selectedList && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-accent/20 bg-accent-soft px-3.5 py-2.5 text-sm text-accent">
                        <span>
                          ¿Añadir «{movie?.title}» a «{selectedList.name}»?
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleConfirmAddToList}
                            disabled={listAddBusy}
                          >
                            {listAddBusy ? "Añadiendo…" : "Confirmar"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmListAdd(false)}
                            disabled={listAddBusy}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}

                    {listAddError && (
                      <p className="mt-2 text-xs text-danger">{listAddError}</p>
                    )}
                    {listAddSuccess && (
                      <p className="mt-2 text-xs text-accent">
                        {listAddSuccess}
                      </p>
                    )}
                  </div>

                  {collectionError && (
                    <p className="mt-2 text-xs text-danger">
                      {collectionError}
                    </p>
                  )}

                  <div className="mt-7 border-t border-line/10 pt-6">
                    <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
                      Sinopsis
                    </h2>
                    <p className="max-w-3xl text-[15px] leading-relaxed text-muted text-pretty">
                      {movie.description?.trim() ||
                        "Todavía no hay una sinopsis disponible para esta película."}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Reparto */}
            <section className="mt-14">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div>
                  <span className="eyebrow mb-3">Quién aparece</span>
                  <h2 className="section-title">Reparto</h2>
                </div>
                {casting.length > 0 && (
                  <span className="text-xs font-medium uppercase tracking-[0.14em] text-faint">
                    {casting.length}{" "}
                    {casting.length === 1 ? "persona" : "personas"}
                  </span>
                )}
              </div>

              {casting.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line/10 bg-surface/60 px-5 py-8 text-sm text-faint">
                  No hay información del reparto para esta película.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {casting.map((member, index) => (
                    <div
                      key={`${member.name}-${index}`}
                      className="group flex items-center gap-3 rounded-2xl border border-line/10 bg-surface p-3.5 transition-all hover:-translate-y-0.5 hover:border-line/15 hover:shadow-[0_18px_36px_-24px_rgba(16,12,30,0.4)]"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold tracking-wide text-white">
                        {initials(member.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {member.name}
                        </p>
                        {member.character && (
                          <p className="truncate text-xs text-faint">
                            {member.character}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Reseñas */}
            <section className="mt-14">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div>
                  <span className="eyebrow mb-3">La comunidad opina</span>
                  <h2 className="section-title">Reseñas</h2>
                </div>
                {reviews.length > 0 && (
                  <span className="text-xs font-medium uppercase tracking-[0.14em] text-faint">
                    {reviews.length}{" "}
                    {reviews.length === 1 ? "reseña" : "reseñas"}
                  </span>
                )}
              </div>

              {auth.isAuthenticated ? (
                <div className="surface mb-6 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-heading text-lg font-semibold text-ink">
                        {myReview ? "Tu reseña" : "Escribe tu reseña"}
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        {myReview
                          ? "Puedes actualizar tu valoración y tu texto, o borrar la reseña."
                          : "Puntúa la película y comparte tu opinión con la comunidad."}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-line/10 bg-ink/5 px-3 py-1 text-xs text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      {myReview ? "Editando como" : "Publicando como"}{" "}
                      <strong className="font-semibold text-ink">
                        {auth.username}
                      </strong>
                    </span>
                  </div>

                  <form onSubmit={handleReviewSubmit} className="mt-5">
                    <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                      Tu valoración
                    </span>
                    <RatingPicker
                      value={reviewRating}
                      onChange={(value) => {
                        setReviewRating(value);
                        setReviewError("");
                        setReviewSuccess("");
                      }}
                    />

                    <label
                      htmlFor="review-content"
                      className="mb-2 mt-5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-faint"
                    >
                      Tu reseña
                    </label>
                    <textarea
                      id="review-content"
                      value={reviewContent}
                      onChange={(event) => {
                        setReviewContent(event.target.value);
                        setReviewError("");
                        setReviewSuccess("");
                      }}
                      rows={4}
                      maxLength={1000}
                      placeholder="¿Qué te ha parecido la película?"
                      className="w-full resize-y rounded-xl border border-transparent bg-ink/5 px-3.5 py-3 text-sm leading-relaxed text-ink placeholder:text-faint transition-colors focus:border-accent/30 focus:bg-surface-2 focus:outline-none focus:ring-2 focus:ring-accent/15"
                    />

                    {!isFavourite && (
                      <label
                        htmlFor="review-favourite"
                        className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-line/10 bg-ink/[0.03] px-3.5 py-3 text-sm text-muted transition-colors hover:border-line/20"
                      >
                        <input
                          id="review-favourite"
                          type="checkbox"
                          checked={markAsFavourite}
                          onChange={(event) => {
                            setMarkAsFavourite(event.target.checked);
                            setReviewError("");
                            setReviewSuccess("");
                          }}
                          className="h-4 w-4 shrink-0 rounded border-line/20"
                        />
                        <span>
                          Añadir también a{" "}
                          <strong className="font-semibold text-ink">
                            favoritas
                          </strong>
                        </span>
                      </label>
                    )}

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs text-faint">
                        {reviewContent.length}/1000 caracteres
                      </span>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        {myReview && (
                          <Button
                            type="button"
                            variant="danger"
                            onClick={() => setConfirmDelete(true)}
                            disabled={reviewSubmitting || reviewDeleting}
                            className="w-full sm:w-auto"
                          >
                            Borrar reseña
                          </Button>
                        )}
                        <Button
                          type="submit"
                          disabled={
                            reviewSubmitting ||
                            reviewDeleting ||
                            reviewRating < 0.5 ||
                            !reviewContent.trim()
                          }
                          className="w-full sm:w-auto"
                        >
                          {reviewSubmitting
                            ? myReview
                              ? "Actualizando…"
                              : "Publicando…"
                            : myReview
                              ? "Actualizar reseña"
                              : "Publicar reseña"}
                        </Button>
                      </div>
                    </div>

                    {confirmDelete && myReview && (
                      <div className="mt-4 rounded-xl border border-danger/20 bg-danger-soft p-4">
                        <p className="text-sm font-medium text-danger">
                          ¿Seguro que quieres borrar tu reseña? Esta acción no
                          se puede deshacer.
                        </p>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <Button
                            type="button"
                            variant="danger"
                            onClick={handleReviewDelete}
                            disabled={reviewDeleting}
                            className="w-full sm:w-auto"
                          >
                            {reviewDeleting ? "Borrando…" : "Sí, borrar reseña"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setConfirmDelete(false)}
                            disabled={reviewDeleting}
                            className="w-full sm:w-auto"
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}

                    {reviewError && (
                      <p
                        role="alert"
                        className="mt-3 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
                      >
                        {reviewError}
                      </p>
                    )}
                    {reviewSuccess && (
                      <p
                        role="status"
                        className="mt-3 rounded-xl border border-accent/20 bg-accent-soft px-3.5 py-2.5 text-sm text-accent"
                      >
                        {reviewSuccess}
                      </p>
                    )}
                  </form>
                </div>
              ) : (
                <div className="surface mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div>
                    <h3 className="font-heading text-lg font-semibold text-ink">
                      ¿Quieres dejar tu reseña?
                    </h3>
                    <p className="mt-1 text-sm text-muted">
                      Inicia sesión para puntuar y compartir tu opinión.
                    </p>
                  </div>
                  <Button onClick={auth.openLogin} className="shrink-0">
                    Iniciar sesión para reseñar
                  </Button>
                </div>
              )}

              {reviews.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line/10 bg-surface/60 px-5 py-8 text-sm text-faint">
                  Todavía no hay reseñas para esta película.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {reviews.map((review, index) => {
                    const isMine =
                      currentUserId != null && review.userId === currentUserId;
                    const authorName = isMine
                      ? "Tú"
                      : review.username || review.user?.username || "Usuario";
                    const authorLink = isMine
                      ? "/profile"
                      : review.userId != null
                        ? `/users/${review.userId}`
                        : null;
                    const reviewId = review.id;
                    const isLiked =
                      reviewId != null && votes[reviewId] === true;
                    const isDisliked =
                      reviewId != null && votes[reviewId] === false;
                    const votePending =
                      reviewId != null && votingReviewId === reviewId;

                    return (
                      <article
                        key={review.id ?? `${review.timestamp}-${index}`}
                        className={`rounded-2xl border p-5 shadow-[0_1px_2px_rgba(16,12,30,0.03)] transition-all hover:border-line/15 hover:shadow-[0_22px_44px_-30px_rgba(16,12,30,0.4)] sm:p-6 ${
                          isMine
                            ? "border-accent/30 bg-accent/[0.04]"
                            : "border-line/10 bg-surface"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                              {initials(authorName)}
                            </span>
                            <div>
                              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                                {authorLink ? (
                                  <Link
                                    to={authorLink}
                                    className="transition-colors hover:text-accent"
                                  >
                                    {authorName}
                                  </Link>
                                ) : (
                                  authorName
                                )}
                                {isMine && (
                                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                                    Tu reseña
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-faint">
                                {formatDate(review.timestamp)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <RatingStars value={review.rating} size="sm" />
                            <span className="text-sm font-semibold text-accent">
                              {review.rating.toFixed(1)}
                            </span>
                          </div>
                        </div>

                        <p className="mt-4 text-[15px] leading-relaxed text-muted text-pretty">
                          {review.content}
                        </p>

                        <div className="mt-5 flex items-center gap-2 border-t border-line/10 pt-4 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              if (reviewId != null)
                                handleVote(reviewId, "like");
                            }}
                            disabled={reviewId == null || votePending}
                            aria-pressed={isLiked}
                            aria-label="Marcar reseña como útil"
                            title={
                              auth.isAuthenticated
                                ? "Me resulta útil"
                                : "Inicia sesión para votar"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              isLiked
                                ? "border-accent/30 bg-accent-soft text-accent"
                                : "border-line/10 text-faint hover:border-line/20 hover:text-ink"
                            }`}
                          >
                            <ThumbIcon type="like" className="h-4 w-4" />
                            {review.likes}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (reviewId != null)
                                handleVote(reviewId, "dislike");
                            }}
                            disabled={reviewId == null || votePending}
                            aria-pressed={isDisliked}
                            aria-label="Marcar reseña como no útil"
                            title={
                              auth.isAuthenticated
                                ? "No me resulta útil"
                                : "Inicia sesión para votar"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              isDisliked
                                ? "border-danger/30 bg-danger-soft text-danger"
                                : "border-line/10 text-faint hover:border-line/20 hover:text-ink"
                            }`}
                          >
                            <ThumbIcon type="dislike" className="h-4 w-4" />
                            {review.dislikes}
                          </button>
                        </div>
                      </article>
                    );
                  })}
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

export default MovieDetailPage;
