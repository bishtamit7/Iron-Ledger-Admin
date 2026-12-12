export type Gender = 'male' | 'female' | 'other';
export type PaymentMethod = 'cash' | 'upi' | 'card';

export type AdminRecord = {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  updated_at: string;
};

export type MemberRecord = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  gender: Gender;
  date_of_birth: string;
  address: string;
  emergency_contact: string;
  joined_date: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PlanRecord = {
  id: string;
  name: string;
  duration_days: number;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type MembershipRecord = {
  id: string;
  member_id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  created_at: string;
  updated_at: string;
};

export type AttendanceRecord = {
  id: string;
  member_id: string;
  check_in_time: string;
  created_at: string;
  updated_at: string;
};

export type PaymentRecord = {
  id: string;
  member_id: string;
  membership_id: string;
  amount: number;
  payment_method: PaymentMethod;
  paid_on: string;
  notes: string | null;
  is_voided: boolean;
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateMembershipWithPaymentResult = {
  membership_id: string;
  payment_id: string;
  start_date: string;
  end_date: string;
  amount: number;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12';
  };
  public: {
    Tables: {
      admins: {
        Row: AdminRecord;
        Insert: {
          id: string;
          email: string;
          full_name: string;
        };
        Update: {
          email?: string;
          full_name?: string;
        };
        Relationships: [];
      };
      members: {
        Row: MemberRecord;
        Insert: {
          id?: string;
          full_name: string;
          phone: string;
          email?: string | null;
          gender: Gender;
          date_of_birth: string;
          address: string;
          emergency_contact: string;
          joined_date?: string;
          notes?: string | null;
          is_active?: boolean;
        };
        Update: {
          full_name?: string;
          phone?: string;
          email?: string | null;
          gender?: Gender;
          date_of_birth?: string;
          address?: string;
          emergency_contact?: string;
          joined_date?: string;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      plans: {
        Row: PlanRecord;
        Insert: {
          id?: string;
          name: string;
          duration_days: number;
          price: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          duration_days?: number;
          price?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      memberships: {
        Row: MembershipRecord;
        Insert: {
          id?: string;
          member_id: string;
          plan_id: string;
          start_date: string;
          end_date: string;
        };
        Update: {
          member_id?: string;
          plan_id?: string;
          start_date?: string;
          end_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'memberships_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance: {
        Row: AttendanceRecord;
        Insert: {
          id?: string;
          member_id: string;
          check_in_time?: string;
        };
        Update: {
          member_id?: string;
          check_in_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      payments: {
        Row: PaymentRecord;
        Insert: {
          id?: string;
          member_id: string;
          membership_id: string;
          amount: number;
          payment_method: PaymentMethod;
          paid_on?: string;
          notes?: string | null;
        };
        Update: {
          notes?: string | null;
          is_voided?: boolean;
          void_reason?: string | null;
          voided_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      create_membership_with_payment: {
        Args: {
          p_member_id: string;
          p_plan_id: string;
          p_start_date?: string | null;
          p_amount?: number | null;
          p_payment_method?: PaymentMethod;
          p_paid_on?: string;
          p_notes?: string | null;
          p_is_renewal?: boolean;
        };
        Returns: CreateMembershipWithPaymentResult;
      };
      check_in_member: {
        Args: {
          p_member_id: string;
        };
        Returns: AttendanceRecord;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
