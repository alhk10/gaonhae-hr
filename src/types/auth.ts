export type UserType = 'employee' | 'student' | 'branch';

// Basic student info for multi-student switching
export interface LinkedStudent {
  id: string;
  name: string;
  email: string;
  studentNumber?: string | undefined;
  currentBelt?: string | undefined;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role?: 'superadmin' | 'manager' | 'employee' | undefined;
  department?: string | undefined;
  employeeId?: string | undefined;
  studentId?: string | undefined;
  managerId?: string | undefined;
}

export interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<{ success: boolean; needsVerification?: boolean | undefined }>;
  logout: () => Promise<void>;
  isLoading: boolean;
  requiresPasswordChange: boolean;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string | undefined }>;
  userrole: 'employee' | 'admin' | 'superadmin' | null;
  userType: UserType | null;
  availableUserTypes: UserType[];
  activeUserType: UserType | null;
  setActiveUserType: (type: UserType) => void;
  userDetails: any;
  adminAccess: any;
  pageAccess: any;
  // Multi-student support
  linkedStudents: LinkedStudent[];
  selectedStudentId: string | null;
  setSelectedStudent: (studentId: string) => void;
}
