import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_QUIZ_SETS } from './domain/sampleQuizzes';
import type { QuizSet, StudentId, StudentProfile } from './domain/types';
import {
  loadQuizSets,
  loadStudents,
  saveQuizSets,
  saveStudents,
  syncRosterToServer,
} from './data/storage';
import { SplashScreen } from './components/SplashScreen';
import { StudentPage } from './pages/StudentPage';

// 라우트별 React.lazy 코드 스플리팅: 학생(/play) 진입 시 교사·도구 청크를 미리 다운로드하지 않음
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const TeacherHubPage = lazy(() =>
  import('./pages/TeacherHubPage').then((m) => ({ default: m.TeacherHubPage })),
);
const ShopPage = lazy(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage })),
);
const SoloArcadePage = lazy(() =>
  import('./pages/SoloArcadePage').then((m) => ({ default: m.SoloArcadePage })),
);
const ToolsPage = lazy(() =>
  import('./pages/ToolsPage').then((m) => ({ default: m.ToolsPage })),
);
const WhiteboardPage = lazy(() =>
  import('./pages/WhiteboardPage').then((m) => ({ default: m.WhiteboardPage })),
);
const LocalSplitPlayPage = lazy(() =>
  import('./pages/LocalSplitPlayPage').then((m) => ({ default: m.LocalSplitPlayPage })),
);

interface RouteLocation {
  pathname: string;
  search: string;
}

function readCurrentLocation(): RouteLocation {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '' };
  }
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

function parseStudentId(raw: string | null): StudentId | null {
  if (raw === 's1' || raw === 's2' || raw === 's3') {
    return raw;
  }
  return null;
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    nav.standalone === true
  );
}

export function App() {
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [route, setRoute] = useState<RouteLocation>(readCurrentLocation);
  const [standaloneLocked] = useState<boolean>(() => isStandalonePwa());
  const [students, setStudents] = useState<StudentProfile[]>(() => loadStudents());
  const [quizSets, setQuizSets] = useState<QuizSet[]>(() =>
    loadQuizSets(DEFAULT_QUIZ_SETS),
  );

  // 아이들 태블릿 홈 화면에 설치한 '원촌게임방' PWA 앱에서는 항상 /play에만 머무름
  useEffect(() => {
    if (!standaloneLocked || typeof window === 'undefined') return;
    if (window.location.pathname !== '/play') {
      window.history.replaceState({}, '', '/play');
      setRoute({ pathname: '/play', search: '' });
    }
  }, [standaloneLocked, route.pathname]);

  const navigate = useCallback((path: string) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({}, '', path);
    setRoute(readCurrentLocation());
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(readCurrentLocation());
    };
    const handleStorage = () => {
      setStudents(loadStudents());
      setQuizSets(loadQuizSets(DEFAULT_QUIZ_SETS));
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleUpdateStudents = useCallback((next: StudentProfile[]) => {
    setStudents(next);
    saveStudents(next);
    void syncRosterToServer(next);
  }, []);

  const handleUpdateQuizSets = useCallback((next: QuizSet[]) => {
    setQuizSets(next);
    saveQuizSets(next);
  }, []);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  let pageNode: ReactNode;
  if (standaloneLocked || route.pathname === '/play') {
    const params = new URLSearchParams(route.search);
    const initialRoomCode = params.get('room') ?? '';
    const initialStudentId = parseStudentId(params.get('student'));
    pageNode = (
      <StudentPage
        students={students}
        initialRoomCode={initialRoomCode}
        initialStudentId={initialStudentId}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  } else if (route.pathname === '/host' || route.pathname === '/teacher') {
    pageNode = (
      <TeacherHubPage
        key={route.pathname}
        initialTab={route.pathname === '/teacher' ? 'teacher' : 'party'}
        students={students}
        quizSets={quizSets}
        onUpdateStudents={handleUpdateStudents}
        onUpdateQuizSets={handleUpdateQuizSets}
        onNavigate={navigate}
      />
    );
  } else if (route.pathname === '/shop') {
    pageNode = (
      <ShopPage
        students={students}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  } else if (route.pathname === '/solo') {
    pageNode = (
      <SoloArcadePage
        students={students}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  } else if (route.pathname === '/tools') {
    pageNode = <ToolsPage students={students} onNavigate={navigate} />;
  } else if (route.pathname === '/whiteboard') {
    pageNode = <WhiteboardPage students={students} onNavigate={navigate} />;
  } else if (route.pathname === '/local-play') {
    pageNode = (
      <LocalSplitPlayPage
        students={students}
        quizSets={quizSets}
        onNavigate={navigate}
      />
    );
  } else {
    pageNode = (
      <HomePage
        students={students}
        quizSets={quizSets}
        onNavigate={navigate}
      />
    );
  }

  return (
    <>
      <Suspense
        fallback={
          <div className="toy-sky-bg flex min-h-[100dvh] items-center justify-center">
            <span className="toy-block-hud bg-white px-6 py-3 font-jua text-xl text-[#1e293b]">
              화면 준비 중...
            </span>
          </div>
        }
      >
        {pageNode}
      </Suspense>
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
    </>
  );
}

export default App;
