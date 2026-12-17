import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronDown,
  Flag,
  Heart,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { COMMUNITY_CHARTER, COMMUNITY_GROUPS } from '../data/saasCatalog';
import {
  addPostComment,
  createCommunityPost,
  deleteCommunityPost,
  fetchCommunityPosts,
  fetchPostComments,
  fetchPostReactions,
  reportCommunityPost,
  togglePostReaction,
} from '../lib/firestoreService';
import { UserPermissions } from '../lib/permissions';
import {
  CommunityComment,
  CommunityGroupId,
  CommunityPost,
  CommunityReactionType,
  UserProfile,
} from '../types/app';

interface CommunityViewProps {
  user: User;
  profile: UserProfile;
  permissions: UserPermissions;
  onOpenOffers?: () => void;
}

const REACTIONS: { id: CommunityReactionType; label: string }[] = [
  { id: 'soutien', label: 'Soutien' },
  { id: 'bravo', label: 'Bravo' },
  { id: 'inspiration', label: 'Inspiration' },
];

const REPORT_REASONS = [
  'Propos irrespectueux ou jugement',
  'Conseil médical ou régime extrême',
  'Publicité ou spam non autorisé',
  'Autre contenu inadapté',
];

function formatCreatedAt(raw: unknown): string {
  if (!raw) return 'À l’instant';
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    const d = (raw as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  }
  return 'Récent';
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  user,
  profile,
  permissions,
  onOpenOffers,
}) => {
  const [groupId, setGroupId] = useState<CommunityGroupId>('generale');
  const [charterOpen, setCharterOpen] = useState(false);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [newPost, setNewPost] = useState('');
  const [posting, setPosting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommunityComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [reactionsByPost, setReactionsByPost] = useState<
    Record<string, { counts: Record<CommunityReactionType, number>; mine: CommunityReactionType | null }>
  >({});
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);

  const activeGroup = COMMUNITY_GROUPS.find((g) => g.id === groupId) || COMMUNITY_GROUPS[0];
  const isPremiumLocked = activeGroup.premiumOnly && !permissions.canAccessCommunityPremium;
  const canPostHere = permissions.canAccessCommunity && !isPremiumLocked;

  const loadPosts = useCallback(async () => {
    if (isPremiumLocked) {
      setPosts([]);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchCommunityPosts(groupId);
      setPosts(list);
      const reactionsEntries = await Promise.all(
        list.slice(0, 20).map(async (p) => {
          const r = await fetchPostReactions(p.id, user.uid);
          return [p.id, r] as const;
        })
      );
      setReactionsByPost(Object.fromEntries(reactionsEntries));
    } finally {
      setLoading(false);
    }
  }, [groupId, isPremiumLocked, user.uid]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPostHere || !newPost.trim()) return;
    setPosting(true);
    setFeedback(null);
    try {
      await createCommunityPost({
        groupId,
        authorUid: user.uid,
        authorName: profile.displayName || 'Membre',
        content: newPost.trim().slice(0, 1200),
      });
      setNewPost('');
      await loadPosts();
    } catch {
      setFeedback('Impossible de publier ce message pour le moment.');
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    await deleteCommunityPost(postId);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleToggleComments = async (postId: string) => {
    const nextOpen = !expandedComments[postId];
    setExpandedComments((prev) => ({ ...prev, [postId]: nextOpen }));
    if (nextOpen && !commentsByPost[postId]) {
      const list = await fetchPostComments(postId);
      setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
    }
  };

  const handleAddComment = async (postId: string) => {
    const text = (commentDrafts[postId] || '').trim();
    if (!canPostHere || !text) return;
    await addPostComment(postId, {
      authorUid: user.uid,
      authorName: profile.displayName || 'Membre',
      content: text.slice(0, 600),
    });
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    const list = await fetchPostComments(postId);
    setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
  };

  const handleToggleReaction = async (postId: string, type: CommunityReactionType) => {
    const current = reactionsByPost[postId]?.mine || null;
    await togglePostReaction(postId, user.uid, current === type ? null : type);
    const updated = await fetchPostReactions(postId, user.uid);
    setReactionsByPost((prev) => ({ ...prev, [postId]: updated }));
  };

  const handleReport = async (post: CommunityPost, reason: string) => {
    await reportCommunityPost({
      postId: post.id,
      postExcerpt: post.content.slice(0, 140),
      reporterUid: user.uid,
      reason,
    });
    setReportingPostId(null);
    setFeedback('Merci pour ton signalement. L’équipe de modération va vérifier ce message.');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
          Entraide bienveillante & modérée
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">Communauté</h1>
      </div>

      {/* Collapsible charter */}
      <section className="rounded-2xl bg-[#E4F0E4]/70 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 overflow-hidden">
        <button
          type="button"
          onClick={() => setCharterOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left min-h-[46px]"
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
            <span>Charte communautaire SHAPELIFT (bienveillance & sécurité)</span>
          </span>
          <ChevronDown className={`w-4 h-4 transition-transform ${charterOpen ? 'rotate-180' : ''}`} />
        </button>
        {charterOpen && (
          <ul className="px-5 pb-4 space-y-1.5 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80 list-disc pl-8">
            {COMMUNITY_CHARTER.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        )}
      </section>

      {/* Group selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {COMMUNITY_GROUPS.map((grp) => (
          <button
            key={grp.id}
            type="button"
            onClick={() => {
              setGroupId(grp.id);
              setFeedback(null);
            }}
            className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
              groupId === grp.id
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-[#07452C]/80 dark:text-[#E4F0E4]/80'
            }`}
          >
            {grp.premiumOnly && <Lock className="w-3 h-3" />}
            <span>{grp.name}</span>
          </button>
        ))}
      </div>

      <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/75">
        <strong>{activeGroup.name} :</strong> {activeGroup.description}
      </p>

      {feedback && (
        <div role="status" className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 px-4 py-3 text-xs font-medium">
          {feedback}
        </div>
      )}

      {isPremiumLocked ? (
        <div className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-8 text-center space-y-3">
          <Lock className="w-6 h-6 text-[#E8774E] mx-auto" />
          <h2 className="text-lg font-semibold">Cercle réservé à l’offre Premium</h2>
          <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 max-w-md mx-auto">
            Ce groupe privé accompagne les membres disposant d’un suivi individuel Premium.
          </p>
          {onOpenOffers && (
            <button
              type="button"
              onClick={onOpenOffers}
              className="min-h-[44px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-medium"
            >
              Découvrir l’offre Premium
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Composer or read-only notice */}
          {canPostHere ? (
            <form
              onSubmit={handlePublish}
              className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-4 sm:p-5 space-y-3"
            >
              <textarea
                rows={3}
                maxLength={1200}
                value={newPost}
                onChange={(e) => setNewPost(e.target.value)}
                placeholder={`Partage une petite victoire, une question ou un encouragement dans ${activeGroup.name}…`}
                className="w-full rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3.5 text-sm resize-y"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#07452C]/60 dark:text-[#E4F0E4]/60">
                  Aucune donnée médicale ni régime strict · Ton prénom affiché : {profile.displayName}
                </span>
                <button
                  type="submit"
                  disabled={posting || !newPost.trim()}
                  className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{posting ? 'Publication…' : 'Publier'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-white/85 dark:bg-[#0C291C]/85 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-[#E8774E] shrink-0 mt-0.5" />
                <span>
                  Avec l’offre <strong>Essentiel</strong>, tu peux consulter les échanges en lecture. Passe à <strong>Transformation</strong> ou <strong>Shapelift Club</strong> pour publier et commenter.
                </span>
              </div>
              {onOpenOffers && (
                <button
                  type="button"
                  onClick={onOpenOffers}
                  className="min-h-[38px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 font-medium whitespace-nowrap"
                >
                  Voir les offres
                </button>
              )}
            </div>
          )}

          {/* Posts list */}
          {loading ? (
            <p className="text-sm text-[#07452C]/65 dark:text-[#E4F0E4]/65 py-6 text-center">
              Chargement des messages…
            </p>
          ) : posts.length === 0 ? (
            <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
              Aucun message dans ce groupe pour le moment. Lance la première discussion avec bienveillance !
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const reactInfo = reactionsByPost[post.id] || {
                  counts: { soutien: 0, bravo: 0, inspiration: 0 },
                  mine: null,
                };
                const comments = commentsByPost[post.id] || [];
                const isCommentsOpen = Boolean(expandedComments[post.id]);
                const canDelete = post.authorUid === user.uid || permissions.canModerate;

                return (
                  <article
                    key={post.id}
                    className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{post.authorName}</p>
                        <p className="text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60">
                          {formatCreatedAt(post.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {post.authorUid !== user.uid && (
                          <button
                            type="button"
                            onClick={() =>
                              setReportingPostId(reportingPostId === post.id ? null : post.id)
                            }
                            aria-label="Signaler ce message"
                            className="min-h-[36px] min-w-[36px] rounded-xl text-[#07452C]/45 dark:text-[#E4F0E4]/45 hover:text-[#E8774E] flex items-center justify-center"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            aria-label="Supprimer ce message"
                            className="min-h-[36px] min-w-[36px] rounded-xl text-[#07452C]/45 dark:text-[#E4F0E4]/45 hover:text-[#B3431D] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>

                    {reportingPostId === post.id && (
                      <div className="rounded-2xl bg-[#E8774E]/10 border border-[#E8774E]/30 p-3 space-y-2">
                        <p className="text-xs font-semibold">Motif du signalement :</p>
                        <div className="flex flex-wrap gap-1.5">
                          {REPORT_REASONS.map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => void handleReport(post, reason)}
                              className="min-h-[34px] rounded-xl bg-white dark:bg-[#061810] px-3 text-xs hover:bg-[#E8774E] hover:text-white transition-colors"
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {REACTIONS.map((r) => {
                          const active = reactInfo.mine === r.id;
                          const count = reactInfo.counts[r.id] || 0;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => void handleToggleReaction(post.id, r.id)}
                              className={`min-h-[34px] rounded-xl px-2.5 text-xs inline-flex items-center gap-1 transition-colors ${
                                active
                                  ? 'bg-[#E4F0E4] dark:bg-[#1B6849] font-semibold'
                                  : 'bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C]/75 dark:text-[#E4F0E4]/75'
                              }`}
                            >
                              {r.id === 'soutien' ? (
                                <Heart className={`w-3 h-3 ${active ? 'fill-[#E8774E] text-[#E8774E]' : ''}`} />
                              ) : (
                                <Sparkles className="w-3 h-3" />
                              )}
                              <span>{r.label}</span>
                              {count > 0 && <span className="tabular-nums">{count}</span>}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleComments(post.id)}
                        className="min-h-[34px] rounded-xl px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{isCommentsOpen ? 'Masquer' : 'Commentaires'}</span>
                      </button>
                    </div>

                    {isCommentsOpen && (
                      <div className="pt-2 space-y-2.5">
                        {comments.length === 0 ? (
                          <p className="text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60">
                            Aucun commentaire pour le moment.
                          </p>
                        ) : (
                          comments.map((c) => (
                            <div
                              key={c.id}
                              className="rounded-xl bg-[#FBFCF6] dark:bg-[#061810] px-3.5 py-2.5 text-xs space-y-0.5"
                            >
                              <p className="font-semibold">
                                {c.authorName}{' '}
                                <span className="font-normal opacity-60">· {formatCreatedAt(c.createdAt)}</span>
                              </p>
                              <p className="leading-relaxed">{c.content}</p>
                            </div>
                          ))
                        )}
                        {canPostHere && (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={600}
                              value={commentDrafts[post.id] || ''}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              placeholder="Écrire un mot encourageant…"
                              className="flex-1 min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddComment(post.id)}
                              className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-3.5 text-xs font-medium"
                            >
                              Envoyer
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
