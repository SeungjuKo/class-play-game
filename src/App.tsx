import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_QUIZ_SETS } from './domain/sampleQuizzes';
import type { QuizSet, StudentId, StudentProfile } from './domain/types';
import {
  loadQuizSets,
  loadStudents,
  saveQuizSets,
  saveStudents,
  syncRosterToServer,
} from './data/storage';
import { HomePage } from './pages/HomePage';
import { HostPage } from './pages/HostPage';
import { LocalSplitPlayPage } from './pages/LocalSplitPlayPage';
import { ShopPage } from './pages/ShopPage';
import { SoloArcadePage } from './pages/SoloArcadePage';
import { StudentPage } from './pages/StudentPage';
import { TeacherPage } from './pages/TeacherPage';
import { ToolsPage } from './pages/ToolsPage';
import { WhiteboardPage } from './pages/WhiteboardPage';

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

  if (standaloneLocked || route.pathname === '/play') {
    const params = new URLSearchParams(route.search);
    const initialRoomCode = params.get('room') ?? '';
    const initialStudentId = parseStudentId(params.get('student'));
    return (
      <StudentPage
        students={students}
        initialRoomCode={initialRoomCode}
        initialStudentId={initialStudentId}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/host') {
    return (
      <HostPage
        students={students}
        quizSets={quizSets}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/shop') {
    return (
      <ShopPage
        students={students}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/solo') {
    return (
      <SoloArcadePage
        students={students}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/play') {
    const params = new URLSearchParams(route.search);
    const initialRoomCode = params.get('room') ?? '';
    const initialStudentId = parseStudentId(params.get('student'));
    return (
      <StudentPage
        key={`${initialRoomCode}-${initialStudentId ?? 'none'}`}
        students={students}
        initialRoomCode={initialRoomCode}
        initialStudentId={initialStudentId}
        onUpdateStudents={handleUpdateStudents}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/teacher') {
    return (
      <TeacherPage
        students={students}
        quizSets={quizSets}
        onUpdateStudents={handleUpdateStudents}
        onUpdateQuizSets={handleUpdateQuizSets}
        onNavigate={navigate}
      />
    );
  }

  if (route.pathname === '/tools') {
    return <ToolsPage students={students} onNavigate={navigate} />;
  }

  if (route.pathname === '/whiteboard') {
    return <WhiteboardPage students={students} onNavigate={navigate} />;
  }

  if (route.pathname === '/local-play') {
    return (
      <LocalSplitPlayPage
        students={students}
        quizSets={quizSets}
        onNavigate={navigate}
      />
    );
  }

  return (
    <HomePage
      students={students}
      quizSets={quizSets}
      onNavigate={navigate}
    />
  );
}

export default App;
