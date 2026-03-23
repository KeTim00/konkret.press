import React, { useState, useEffect } from 'react';
import {
  Newspaper,
  ShieldAlert,
  MessageSquare,
  User as UserIcon,
  LogOut,
  Plus,
  X,
  Globe,
  Zap,
  Lock,
  Eye,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  deleteDoc,
  doc,
} from 'firebase/firestore';

// --- KONFIGURACJA FIREBASE (Hybryda dla Preview i Produkcji) ---
// Na Vercelu pobierze dane z plików .env, w podglądzie użyje zmiennych systemowych.
const isCanvas = typeof __firebase_config !== 'undefined';
const firebaseConfig = isCanvas
  ? JSON.parse(__firebase_config)
  : {
      apiKey: 'PODMIEN_MNIE', // docelowo np. import.meta.env.VITE_FIREBASE_API_KEY
      authDomain: 'PODMIEN_MNIE',
      projectId: 'PODMIEN_MNIE',
      storageBucket: 'PODMIEN_MNIE',
      messagingSenderId: 'PODMIEN_MNIE',
      appId: 'PODMIEN_MNIE',
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'veritas-production';

// --- GŁÓWNY ADMIN ---
const ADMIN_EMAIL = 'ketim00@gmail.com';

// --- TYPY DANYCH ---
interface Article {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  date: string;
  author: string;
}

interface Comment {
  id: string;
  articleId: string;
  author: string;
  text: string;
  date: string;
}

export default function App() {
  // --- STANY BAZY DANYCH ---
  const [articles, setArticles] = useState<Article[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);

  // --- STANY AUTORYZACJI ---
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // --- STANY UI ---
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isNewArticleModalOpen, setIsNewArticleModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAdmin = user?.email === ADMIN_EMAIL;

  // --- LOGIKA FIREBASE ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (
          isCanvas &&
          typeof __initial_auth_token !== 'undefined' &&
          __initial_auth_token
        ) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Auth init error:', err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return; // Zabezpieczenie przed pobieraniem bez tokena

    const articlesRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'articles'
    );
    const commentsRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'comments'
    );

    const unsubArticles = onSnapshot(
      articlesRef,
      (snapshot) => {
        const fetched = snapshot.docs.map(
          (doc) => ({ id: doc.id, ...doc.data() } as Article)
        );
        fetched.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setArticles(fetched);
      },
      (err) => console.error('Błąd pobierania artykułów:', err)
    );

    const unsubComments = onSnapshot(
      commentsRef,
      (snapshot) => {
        const fetched = snapshot.docs.map(
          (doc) => ({ id: doc.id, ...doc.data() } as Comment)
        );
        fetched.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setComments(fetched);
      },
      (err) => console.error('Błąd pobierania komentarzy:', err)
    );

    return () => {
      unsubArticles();
      unsubComments();
    };
  }, [user]);

  // --- POMOCNICZE FUNKCJE ---
  const getDisplayName = () => {
    if (!user) return 'Anonim';
    if (user.isAnonymous) return 'Anonim';
    if (user.email === ADMIN_EMAIL) return 'Główny Analityk';
    if (user.email?.endsWith('@veritas.local'))
      return user.email.replace('@veritas.local', '');
    return user.email?.split('@')[0] || 'Nieznany';
  };

  const handleLogout = async () => {
    await signOut(auth);
    await signInAnonymously(auth); // Powrót do trybu anonimowego po wylogowaniu
  };

  const deleteArticle = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(
        doc(db, 'artifacts', appId, 'public', 'data', 'articles', id)
      );
      if (selectedArticle?.id === id) setSelectedArticle(null);
    } catch (e) {
      console.error(e);
    }
  };

  const deleteComment = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(
        doc(db, 'artifacts', appId, 'public', 'data', 'comments', id)
      );
    } catch (e) {
      console.error(e);
    }
  };

  // --- KOMPONENTY WEWNĘTRZNE UI ---

  const AuthModal = () => {
    const [isLogin, setIsLogin] = useState(true);
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const submitAuth = async () => {
      setErrorMsg('');
      if (!identifier || !password) {
        setErrorMsg('Wypełnij wszystkie pola.');
        return;
      }
      setLoading(true);

      // Magia kont bez emaila - dodajemy wirtualną domenę jeśli to zwykły login
      const emailToUse = identifier.includes('@')
        ? identifier
        : `${identifier}@veritas.local`;

      try {
        if (isLogin) {
          await signInWithEmailAndPassword(auth, emailToUse, password);
        } else {
          await createUserWithEmailAndPassword(auth, emailToUse, password);
        }
        setIsAuthModalOpen(false);
      } catch (err: any) {
        if (err.code === 'auth/email-already-in-use')
          setErrorMsg('Ten identyfikator jest już zajęty.');
        else if (
          err.code === 'auth/wrong-password' ||
          err.code === 'auth/user-not-found' ||
          err.code === 'auth/invalid-credential'
        )
          setErrorMsg('Błędne dane dostępowe.');
        else if (err.code === 'auth/weak-password')
          setErrorMsg('Hasło jest zbyt słabe (min. 6 znaków).');
        else setErrorMsg('Wystąpił błąd weryfikacji.');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-zinc-950 border border-zinc-800 p-8 w-full max-w-md relative shadow-2xl shadow-red-900/20">
          <button
            onClick={() => {
              setIsAuthModalOpen(false);
              setErrorMsg('');
            }}
            className="absolute top-4 right-4 text-zinc-400 hover:text-white"
          >
            <X size={24} />
          </button>
          <h2 className="text-2xl font-bold mb-6 text-white uppercase tracking-wider flex items-center gap-2">
            <Lock className="text-red-500" size={24} />
            {isLogin ? 'Autoryzacja' : 'Inicjacja'}
          </h2>

          {errorMsg && (
            <div className="mb-4 bg-red-950/50 border border-red-500 text-red-500 p-3 text-sm flex items-center gap-2">
              <AlertTriangle size={16} /> {errorMsg}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Identyfikator{' '}
                <span className="text-zinc-700">(Admin: użyj emaila)</span>
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 text-white p-3 focus:outline-none focus:border-red-500 transition-colors"
                placeholder="Unikalna nazwa (bez spacji)"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Klucz dostępu
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 text-white p-3 focus:outline-none focus:border-red-500 transition-colors"
                placeholder="••••••••"
              />
            </div>
            <button
              onClick={submitAuth}
              disabled={loading}
              className="w-full bg-white text-black font-bold uppercase tracking-wider p-3 hover:bg-zinc-200 transition-colors mt-4 disabled:opacity-50"
            >
              {loading ? 'Przetwarzanie...' : isLogin ? 'Wejdź' : 'Dołącz'}
            </button>
            <p
              className="text-center text-sm text-zinc-500 mt-4 cursor-pointer hover:text-white transition-colors"
              onClick={() => {
                setIsLogin(!isLogin);
                setErrorMsg('');
              }}
            >
              {isLogin
                ? 'Brak tożsamości? Utwórz profil.'
                : 'Masz profil? Zaloguj się.'}
            </p>
          </div>
        </div>
      </div>
    );
  };

  const NewArticleModal = () => {
    const [title, setTitle] = useState('');
    const [summary, setSummary] = useState('');
    const [content, setContent] = useState('');
    const [category, setCategory] = useState('Świat');
    const [loading, setLoading] = useState(false);

    const publish = async () => {
      if (!title || !content) return;
      setLoading(true);
      try {
        await addDoc(
          collection(db, 'artifacts', appId, 'public', 'data', 'articles'),
          {
            title,
            summary,
            content,
            category,
            date: new Date().toISOString(),
            author: 'Główny Analityk',
          }
        );
        setIsNewArticleModalOpen(false);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-zinc-950 border border-red-900/50 p-8 w-full max-w-2xl relative my-8">
          <button
            onClick={() => setIsNewArticleModalOpen(false)}
            className="absolute top-4 right-4 text-zinc-400 hover:text-white"
          >
            <X size={24} />
          </button>
          <h2 className="text-2xl font-bold mb-6 text-white uppercase tracking-wider flex items-center gap-2">
            <ShieldAlert className="text-red-500" size={24} />
            Nadawanie Komunikatu (Admin)
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Nagłówek
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 text-white p-3 focus:border-red-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Kategoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 text-white p-3 focus:border-red-500 outline-none"
              >
                <option>Świat</option>
                <option>Polska</option>
                <option>Geopolityka</option>
                <option>Technologie</option>
                <option>Społeczeństwo</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Krótkie streszczenie (Wstęp)
              </label>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={2}
                className="w-full bg-zinc-900 border border-zinc-800 text-white p-3 focus:border-red-500 outline-none resize-none"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 uppercase tracking-widest mb-1">
                Pełna treść (Możesz używać Enterów dla akapitów)
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={8}
                className="w-full bg-zinc-900 border border-zinc-800 text-white p-3 focus:border-red-500 outline-none resize-none"
              />
            </div>
            <button
              onClick={publish}
              disabled={loading}
              className="w-full bg-red-600 text-white font-bold uppercase tracking-wider p-4 hover:bg-red-700 transition-colors mt-4 disabled:opacity-50"
            >
              {loading ? 'Szyfrowanie i Wysyłanie...' : 'Opublikuj Prawdę'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const ArticleView = ({ article }: { article: Article }) => {
    const [newComment, setNewComment] = useState('');
    const articleComments = comments.filter((c) => c.articleId === article.id);

    const publishComment = async () => {
      if (!newComment.trim()) return;
      try {
        await addDoc(
          collection(db, 'artifacts', appId, 'public', 'data', 'comments'),
          {
            articleId: article.id,
            author: getDisplayName(),
            text: newComment,
            date: new Date().toISOString(),
          }
        );
        setNewComment('');
      } catch (e) {
        console.error(e);
      }
    };

    return (
      <div className="max-w-4xl mx-auto pb-24">
        <div className="flex justify-between items-center mb-8">
          <button
            onClick={() => setSelectedArticle(null)}
            className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors uppercase text-sm tracking-wider font-bold"
          >
            <X size={16} /> Powrót do strumienia
          </button>
          {isAdmin && (
            <button
              onClick={() => deleteArticle(article.id)}
              className="flex items-center gap-2 text-red-500 hover:text-red-400 text-sm tracking-wider font-bold uppercase transition-colors"
            >
              <Trash2 size={16} /> Usuń Raport
            </button>
          )}
        </div>

        <article className="mb-16">
          <div className="flex items-center gap-3 mb-6">
            <span className="bg-red-950/50 text-red-500 border border-red-900/50 px-3 py-1 text-xs uppercase tracking-widest font-bold">
              {article.category}
            </span>
            <span className="text-zinc-500 text-sm font-mono">
              {new Date(article.date).toLocaleDateString()}
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-6 leading-tight">
            {article.title}
          </h1>
          <p className="text-xl text-zinc-300 font-medium mb-8 leading-relaxed border-l-4 border-red-500 pl-6 py-2">
            {article.summary}
          </p>
          <div className="prose prose-invert prose-lg max-w-none text-zinc-400 font-serif leading-loose whitespace-pre-wrap">
            {article.content}
          </div>
        </article>

        {/* Sekcja Komentarzy */}
        <section className="border-t border-zinc-800 pt-12">
          <h3 className="text-2xl font-bold text-white mb-8 flex items-center gap-2 uppercase tracking-wider">
            <MessageSquare size={24} className="text-zinc-500" />
            Głos Społeczności ({articleComments.length})
          </h3>

          <div className="mb-10 bg-zinc-900/50 border border-zinc-800 p-6">
            <p className="text-xs text-zinc-500 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Eye size={14} /> Identyfikator dyskusji:{' '}
              <span className="text-white font-bold">{getDisplayName()}</span>
            </p>
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Wprowadź swoje spostrzeżenia..."
              className="w-full bg-black border border-zinc-800 text-white p-4 focus:border-zinc-500 outline-none resize-none mb-4"
              rows={3}
            />
            <button
              onClick={publishComment}
              className="bg-white text-black font-bold uppercase tracking-wider px-6 py-3 hover:bg-zinc-200 transition-colors"
            >
              Nadaj Komunikat
            </button>
          </div>

          <div className="space-y-6">
            {articleComments.map((comment) => (
              <div
                key={comment.id}
                className="bg-zinc-950 border border-zinc-900 p-6 relative group"
              >
                <div className="flex justify-between items-center mb-4">
                  <span
                    className={`font-bold ${
                      comment.author === 'Anonim'
                        ? 'text-zinc-500'
                        : comment.author === 'Główny Analityk'
                        ? 'text-red-500'
                        : 'text-zinc-300'
                    }`}
                  >
                    {comment.author}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-zinc-600 font-mono">
                      {new Date(comment.date).toLocaleString()}
                    </span>
                    {isAdmin && (
                      <button
                        onClick={() => deleteComment(comment.id)}
                        className="text-zinc-700 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-zinc-400 whitespace-pre-wrap">
                  {comment.text}
                </p>
              </div>
            ))}
            {articleComments.length === 0 && (
              <p className="text-zinc-600 italic text-center py-8">
                Brak zapisów. Bądź pierwszym weryfikatorem.
              </p>
            )}
          </div>
        </section>
      </div>
    );
  };

  if (authLoading)
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white font-mono uppercase tracking-widest">
        Inicjalizacja Węzła...
      </div>
    );

  // --- GŁÓWNY RENDER ---
  return (
    <div className="min-h-screen bg-black text-zinc-300 font-sans selection:bg-red-500/30">
      {/* Nawigacja */}
      <nav className="border-b border-zinc-900 sticky top-0 bg-black/80 backdrop-blur-lg z-40">
        <div className="max-w-6xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Zap className="text-red-500" size={32} />
            <div>
              <h1 className="text-white font-extrabold text-xl uppercase tracking-tighter leading-none">
                VERITAS
              </h1>
              <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">
                Sieć Informacyjna
              </span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            {isAdmin && (
              <button
                onClick={() => setIsNewArticleModalOpen(true)}
                className="flex items-center gap-2 text-white bg-red-600 hover:bg-red-700 px-4 py-2 font-bold uppercase text-xs tracking-wider transition-colors shadow-lg shadow-red-900/50"
              >
                <Plus size={16} /> Dodaj Raport
              </button>
            )}

            {!user?.isAnonymous ? (
              <div className="flex items-center gap-4">
                <span
                  className={`text-sm font-bold flex items-center gap-2 ${
                    isAdmin ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {isAdmin ? (
                    <ShieldAlert size={16} />
                  ) : (
                    <UserIcon size={16} className="text-zinc-500" />
                  )}
                  {getDisplayName()}
                </span>
                <button
                  onClick={handleLogout}
                  className="text-zinc-500 hover:text-white transition-colors"
                  title="Wyloguj"
                >
                  <LogOut size={20} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors uppercase text-sm tracking-wider font-bold"
              >
                <Lock size={16} /> Logowanie
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Główna zawartość */}
      <main className="max-w-6xl mx-auto px-4 py-12">
        {selectedArticle ? (
          <ArticleView article={selectedArticle} />
        ) : (
          <>
            <div className="mb-12 border-b border-zinc-900 pb-4 flex justify-between items-end">
              <h2 className="text-3xl font-extrabold text-white uppercase tracking-tight flex items-center gap-3">
                <Globe className="text-red-500" size={28} />
                Strumień Danych
              </h2>
            </div>

            {articles.length === 0 ? (
              <div className="text-center py-20 border border-zinc-900 bg-zinc-950/50">
                <ShieldAlert size={48} className="mx-auto text-zinc-700 mb-4" />
                <h3 className="text-xl font-bold text-zinc-500 uppercase tracking-widest">
                  Brak odtajnionych raportów
                </h3>
                <p className="text-zinc-600 mt-2">
                  Baza danych jest pusta. Oczekujemy na wkład Głównego
                  Analityka.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {articles.map((article, index) => (
                  <div
                    key={article.id}
                    onClick={() => setSelectedArticle(article)}
                    className={`group cursor-pointer bg-zinc-950 border border-zinc-900 hover:border-red-900/50 transition-all duration-300 flex flex-col ${
                      index === 0
                        ? 'md:col-span-2 lg:col-span-3 lg:flex-row'
                        : ''
                    }`}
                  >
                    <div
                      className={`p-8 flex-1 flex flex-col justify-between ${
                        index === 0 ? 'lg:p-12' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-3 mb-4">
                          <span className="text-red-500 text-xs uppercase tracking-widest font-bold font-mono">
                            {article.category}
                          </span>
                          <span className="text-zinc-600 text-xs font-mono">
                            {new Date(article.date).toLocaleDateString()}
                          </span>
                        </div>
                        <h3
                          className={`font-extrabold text-white mb-4 group-hover:text-red-400 transition-colors ${
                            index === 0
                              ? 'text-3xl lg:text-5xl leading-tight'
                              : 'text-xl leading-snug'
                          }`}
                        >
                          {article.title}
                        </h3>
                        <p className="text-zinc-400 leading-relaxed mb-6">
                          {article.summary}
                        </p>
                      </div>
                      <div className="text-zinc-600 text-sm font-bold uppercase tracking-widest flex items-center gap-2">
                        Analizuj{' '}
                        <Zap
                          size={14}
                          className="group-hover:text-red-500 transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Modale */}
      {isAuthModalOpen && <AuthModal />}
      {isNewArticleModalOpen && <NewArticleModal />}
    </div>
  );
}
