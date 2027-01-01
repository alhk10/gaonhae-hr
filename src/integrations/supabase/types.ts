export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      access_unlock_log: {
        Row: {
          id: string
          password_hash: string
          scope: string | null
          unlocked_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          password_hash: string
          scope?: string | null
          unlocked_at?: string
        }
        Update: {
          id?: string
          password_hash?: string
          scope?: string | null
          unlocked_at?: string
        }
        Relationships: []
      }
      access_unlock_passwords: {
        Row: {
          branch_id: string | null
          label: string | null
          password_hash: string
          view_only: boolean
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          label?: string | null
          password_hash: string
          view_only?: boolean
        }
        Update: {
          branch_id?: string | null
          label?: string | null
          password_hash?: string
          view_only?: boolean
        }
        Relationships: []
      }
      admin_access: {
        Row: {
          attendance: boolean | null
          claims: boolean | null
          created_at: string | null
          employee_id: string | null
          employees: boolean | null
          id: number
          leave_management: boolean | null
          payroll: boolean | null
          reports: boolean | null
          slot_booking: boolean | null
          slotBooking: boolean | null
        }
        ComputedFields: never
        Insert: {
          attendance?: boolean | null
          claims?: boolean | null
          created_at?: string | null
          employee_id?: string | null
          employees?: boolean | null
          id?: number
          leave_management?: boolean | null
          payroll?: boolean | null
          reports?: boolean | null
          slot_booking?: boolean | null
          slotBooking?: boolean | null
        }
        Update: {
          attendance?: boolean | null
          claims?: boolean | null
          created_at?: string | null
          employee_id?: string | null
          employees?: boolean | null
          id?: number
          leave_management?: boolean | null
          payroll?: boolean | null
          reports?: boolean | null
          slot_booking?: boolean | null
          slotBooking?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_access_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_access_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_marketing_assets: {
        Row: {
          branch_id: string | null
          copy: Json | null
          created_at: string
          created_by_email: string | null
          format: string
          id: string
          image_path: string | null
          inputs: NonNullable<Json>
          logo_choice: string | null
          model: string | null
          qr_choice: string | null
          reference_paths: string[] | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          copy?: Json | null
          created_at?: string
          created_by_email?: string | null
          format?: string
          id?: string
          image_path?: string | null
          inputs?: NonNullable<Json>
          logo_choice?: string | null
          model?: string | null
          qr_choice?: string | null
          reference_paths?: string[] | null
        }
        Update: {
          branch_id?: string | null
          copy?: Json | null
          created_at?: string
          created_by_email?: string | null
          format?: string
          id?: string
          image_path?: string | null
          inputs?: NonNullable<Json>
          logo_choice?: string | null
          model?: string | null
          qr_choice?: string | null
          reference_paths?: string[] | null
        }
        Relationships: []
      }
      allowances: {
        Row: {
          amount: number
          created_at: string | null
          employee_id: string | null
          id: number
          name: string
          type: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          employee_id?: string | null
          id?: number
          name: string
          type?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          employee_id?: string | null
          id?: number
          name?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "allowances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allowances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          break_end: string | null
          break_start: string | null
          check_in: string | null
          check_out: string | null
          clock_in_location: string | null
          clock_out_location: string | null
          created_at: string | null
          date: string
          employee_id: string | null
          hours_worked: number | null
          id: number
          location: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          break_end?: string | null
          break_start?: string | null
          check_in?: string | null
          check_out?: string | null
          clock_in_location?: string | null
          clock_out_location?: string | null
          created_at?: string | null
          date: string
          employee_id?: string | null
          hours_worked?: number | null
          id?: number
          location?: string | null
          status: string
        }
        Update: {
          break_end?: string | null
          break_start?: string | null
          check_in?: string | null
          check_out?: string | null
          clock_in_location?: string | null
          clock_out_location?: string | null
          created_at?: string | null
          date?: string
          employee_id?: string | null
          hours_worked?: number | null
          id?: number
          location?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_settings: {
        Row: {
          branch_name: string
          created_at: string | null
          friday_end: string | null
          friday_start: string | null
          grace_period_minutes: number | null
          id: string
          is_active: boolean | null
          monday_end: string | null
          monday_start: string | null
          saturday_end: string | null
          saturday_start: string | null
          sunday_end: string | null
          sunday_start: string | null
          thursday_end: string | null
          thursday_start: string | null
          tuesday_end: string | null
          tuesday_start: string | null
          updated_at: string | null
          wednesday_end: string | null
          wednesday_start: string | null
        }
        ComputedFields: never
        Insert: {
          branch_name: string
          created_at?: string | null
          friday_end?: string | null
          friday_start?: string | null
          grace_period_minutes?: number | null
          id?: string
          is_active?: boolean | null
          monday_end?: string | null
          monday_start?: string | null
          saturday_end?: string | null
          saturday_start?: string | null
          sunday_end?: string | null
          sunday_start?: string | null
          thursday_end?: string | null
          thursday_start?: string | null
          tuesday_end?: string | null
          tuesday_start?: string | null
          updated_at?: string | null
          wednesday_end?: string | null
          wednesday_start?: string | null
        }
        Update: {
          branch_name?: string
          created_at?: string | null
          friday_end?: string | null
          friday_start?: string | null
          grace_period_minutes?: number | null
          id?: string
          is_active?: boolean | null
          monday_end?: string | null
          monday_start?: string | null
          saturday_end?: string | null
          saturday_start?: string | null
          sunday_end?: string | null
          sunday_start?: string | null
          thursday_end?: string | null
          thursday_start?: string | null
          tuesday_end?: string | null
          tuesday_start?: string | null
          updated_at?: string | null
          wednesday_end?: string | null
          wednesday_start?: string | null
        }
        Relationships: []
      }
      attendance_statuses: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      auto_invoice_failures: {
        Row: {
          created_at: string
          error_message: string
          id: string
          source: string
          submission_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          id?: string
          source: string
          submission_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string
          id?: string
          source?: string
          submission_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      bank_payer_aliases: {
        Row: {
          created_at: string
          created_by: string | null
          created_from_txn: string | null
          customer_name: string | null
          id: string
          payer_name: string
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_from_txn?: string | null
          customer_name?: string | null
          id?: string
          payer_name: string
          student_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_from_txn?: string | null
          customer_name?: string | null
          id?: string
          payer_name?: string
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_payer_aliases_created_from_txn_fkey"
            columns: ["created_from_txn"]
            isOneToOne: false
            referencedRelation: "bank_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_payer_aliases_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_sync_state: {
        Row: {
          last_count: number | null
          last_error: string | null
          last_synced_at: string | null
          source: string
          sync_token: string
        }
        ComputedFields: never
        Insert: {
          last_count?: number | null
          last_error?: string | null
          last_synced_at?: string | null
          source: string
          sync_token?: string
        }
        Update: {
          last_count?: number | null
          last_error?: string | null
          last_synced_at?: string | null
          source?: string
          sync_token?: string
        }
        Relationships: []
      }
      bank_transaction_payments: {
        Row: {
          created_at: string
          id: string
          payment_id: string
          txn_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payment_id: string
          txn_id: string
        }
        Update: {
          created_at?: string
          id?: string
          payment_id?: string
          txn_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_transaction_payments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transaction_payments_txn_id_fkey"
            columns: ["txn_id"]
            isOneToOne: false
            referencedRelation: "bank_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_transactions: {
        Row: {
          account_last4: string | null
          amount: number
          created_at: string
          currency: string
          gmail_message_id: string
          id: string
          matched_at: string | null
          matched_by: string | null
          matched_payment_id: string | null
          method: string | null
          no_auto_match: boolean
          payer_name: string | null
          raw_snippet: string | null
          received_at: string
          source: string
          status: string
          status_reason: string | null
          txn_ref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_last4?: string | null
          amount: number
          created_at?: string
          currency?: string
          gmail_message_id: string
          id?: string
          matched_at?: string | null
          matched_by?: string | null
          matched_payment_id?: string | null
          method?: string | null
          no_auto_match?: boolean
          payer_name?: string | null
          raw_snippet?: string | null
          received_at: string
          source?: string
          status?: string
          status_reason?: string | null
          txn_ref: string
          updated_at?: string
        }
        Update: {
          account_last4?: string | null
          amount?: number
          created_at?: string
          currency?: string
          gmail_message_id?: string
          id?: string
          matched_at?: string | null
          matched_by?: string | null
          matched_payment_id?: string | null
          method?: string | null
          no_auto_match?: boolean
          payer_name?: string | null
          raw_snippet?: string | null
          received_at?: string
          source?: string
          status?: string
          status_reason?: string | null
          txn_ref?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_matched_payment_id_fkey"
            columns: ["matched_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_statuses: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      branch_journal_entries: {
        Row: {
          amount: number
          branch_id: string
          category: string | null
          created_at: string
          created_by_label: string | null
          description: string
          direction: string
          entry_date: string
          id: string
          receipt_path: string | null
          remark: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          category?: string | null
          created_at?: string
          created_by_label?: string | null
          description?: string
          direction?: string
          entry_date?: string
          id?: string
          receipt_path?: string | null
          remark?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string | null
          created_at?: string
          created_by_label?: string | null
          description?: string
          direction?: string
          entry_date?: string
          id?: string
          receipt_path?: string | null
          remark?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      branch_operating_schedule: {
        Row: {
          branch_id: string
          close_time: string | null
          created_at: string | null
          id: string
          is_open: boolean
          notes: string | null
          open_time: string | null
          updated_at: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          close_time?: string | null
          created_at?: string | null
          id?: string
          is_open?: boolean
          notes?: string | null
          open_time?: string | null
          updated_at?: string | null
          weekday: number
        }
        Update: {
          branch_id?: string
          close_time?: string | null
          created_at?: string | null
          id?: string
          is_open?: boolean
          notes?: string | null
          open_time?: string | null
          updated_at?: string | null
          weekday?: number
        }
        Relationships: []
      }
      branch_profit_loss_entries: {
        Row: {
          amount: number
          branch_id: string
          category: string
          cost_price: number | null
          created_at: string
          created_by: string | null
          description: string | null
          discount_percentage: number | null
          id: string
          month: number
          quantity: number | null
          sales_amount: number | null
          share_percentage: number | null
          subcategory: string
          type: string
          updated_at: string
          updated_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          category: string
          cost_price?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_percentage?: number | null
          id?: string
          month: number
          quantity?: number | null
          sales_amount?: number | null
          share_percentage?: number | null
          subcategory: string
          type: string
          updated_at?: string
          updated_by?: string | null
          year: number
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string
          cost_price?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_percentage?: number | null
          id?: string
          month?: number
          quantity?: number | null
          sales_amount?: number | null
          share_percentage?: number | null
          subcategory?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
          year?: number
        }
        Relationships: []
      }
      branch_timetables: {
        Row: {
          age_from: number | null
          age_group: string | null
          age_to: number | null
          belt_levels: string[] | null
          belt_range_max: string | null
          belt_range_min: string | null
          branch_id: string
          class_type: string
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          instructor_name: string | null
          is_active: boolean | null
          max_capacity: number | null
          specific_dates: string[] | null
          start_time: string
          updated_at: string
          updated_by: string | null
          weekday: number | null
        }
        ComputedFields: never
        Insert: {
          age_from?: number | null
          age_group?: string | null
          age_to?: number | null
          belt_levels?: string[] | null
          belt_range_max?: string | null
          belt_range_min?: string | null
          branch_id: string
          class_type: string
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          instructor_name?: string | null
          is_active?: boolean | null
          max_capacity?: number | null
          specific_dates?: string[] | null
          start_time: string
          updated_at?: string
          updated_by?: string | null
          weekday?: number | null
        }
        Update: {
          age_from?: number | null
          age_group?: string | null
          age_to?: number | null
          belt_levels?: string[] | null
          belt_range_max?: string | null
          belt_range_min?: string | null
          branch_id?: string
          class_type?: string
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          instructor_name?: string | null
          is_active?: boolean | null
          max_capacity?: number | null
          specific_dates?: string[] | null
          start_time?: string
          updated_at?: string
          updated_by?: string | null
          weekday?: number | null
        }
        Relationships: []
      }
      branches: {
        Row: {
          address: string
          color: string
          country: string | null
          created_at: string | null
          currency: string | null
          id: string
          name: string
          stripe_account_id: string | null
          term_fees_external: boolean
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          color?: string
          country?: string | null
          created_at?: string | null
          currency?: string | null
          id: string
          name: string
          stripe_account_id?: string | null
          term_fees_external?: boolean
          updated_at?: string | null
        }
        Update: {
          address?: string
          color?: string
          country?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          name?: string
          stripe_account_id?: string | null
          term_fees_external?: boolean
          updated_at?: string | null
        }
        Relationships: []
      }
      brand_settings: {
        Row: {
          branch_id: string | null
          caption_style: string | null
          created_at: string
          default_hashtags: string[] | null
          id: string
          keywords: string[] | null
          language: string | null
          tone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          caption_style?: string | null
          created_at?: string
          default_hashtags?: string[] | null
          id?: string
          keywords?: string[] | null
          language?: string | null
          tone?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          caption_style?: string | null
          created_at?: string
          default_hashtags?: string[] | null
          id?: string
          keywords?: string[] | null
          language?: string | null
          tone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_settings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      cctv_camera_secrets: {
        Row: {
          camera_id: string
          created_at: string
          id: string
          password: string | null
          rtsp_url: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          camera_id: string
          created_at?: string
          id?: string
          password?: string | null
          rtsp_url: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          camera_id?: string
          created_at?: string
          id?: string
          password?: string | null
          rtsp_url?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cctv_camera_secrets_camera_id_fkey"
            columns: ["camera_id"]
            isOneToOne: true
            referencedRelation: "cctv_cameras"
            referencedColumns: ["id"]
          },
        ]
      }
      cctv_cameras: {
        Row: {
          branch_id: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          mediamtx_path: string
          name: string
          supports_playback: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          mediamtx_path: string
          name: string
          supports_playback?: boolean
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          mediamtx_path?: string
          name?: string
          supports_playback?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cctv_cameras_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          employee_id: string | null
          file_name: string
          file_size: number
          file_type: string
          id: string
          name: string
          upload_date: string | null
        }
        ComputedFields: never
        Insert: {
          employee_id?: string | null
          file_name: string
          file_size: number
          file_type: string
          id?: string
          name: string
          upload_date?: string | null
        }
        Update: {
          employee_id?: string | null
          file_name?: string
          file_size?: number
          file_type?: string
          id?: string
          name?: string
          upload_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_types: {
        Row: {
          co_pay: number
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          limit_amount: number | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          co_pay?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          limit_amount?: number | null
          name: string
          updated_at?: string
        }
        Update: {
          co_pay?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          limit_amount?: number | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      claims: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string | null
          description: string
          employee_id: string | null
          id: number
          paid_in_payroll_month: string | null
          receipt_url: string | null
          reviewed_by: string | null
          reviewed_date: string | null
          status: string
          submitted_date: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id?: string | null
          created_at?: string | null
          description: string
          employee_id?: string | null
          id?: number
          paid_in_payroll_month?: string | null
          receipt_url?: string | null
          reviewed_by?: string | null
          reviewed_date?: string | null
          status?: string
          submitted_date?: string | null
          type: string
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string | null
          description?: string
          employee_id?: string | null
          id?: number
          paid_in_payroll_month?: string | null
          receipt_url?: string | null
          reviewed_by?: string | null
          reviewed_date?: string | null
          status?: string
          submitted_date?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      class_pricing_tiers: {
        Row: {
          branch_id: string
          class_type: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean | null
          price_per_lesson: number | null
          price_per_week: number
          tier_display_name: string
          tier_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          class_type: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          price_per_lesson?: number | null
          price_per_week?: number
          tier_display_name: string
          tier_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          class_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          price_per_lesson?: number | null
          price_per_week?: number
          tier_display_name?: string
          tier_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      clock_status: {
        Row: {
          clock_in_time: string | null
          clock_out_time: string | null
          created_at: string
          date: string
          employee_id: string
          id: string
          location: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clock_in_time?: string | null
          clock_out_time?: string | null
          created_at?: string
          date?: string
          employee_id: string
          id?: string
          location?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          clock_in_time?: string | null
          clock_out_time?: string | null
          created_at?: string
          date?: string
          employee_id?: string
          id?: string
          location?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      competition_event_categories: {
        Row: {
          created_at: string
          display_order: number
          event_id: string
          id: string
          is_active: boolean
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          event_id: string
          id?: string
          is_active?: boolean
          product_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          event_id?: string
          id?: string
          is_active?: boolean
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_event_categories_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_event_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_events: {
        Row: {
          coaching_amount: number | null
          coaching_label: string | null
          coaching_pricing_mode: string
          coaching_product_id: string | null
          coaching_required: boolean
          created_at: string
          display_order: number
          extra_lines: NonNullable<Json>
          gst_inclusive: boolean
          id: string
          indemnity_clause: string | null
          indemnity_template_name: string | null
          indemnity_template_url: string | null
          is_active: boolean
          name: string
          registration_deadline: string | null
          require_grading_card: boolean
          require_indemnity_form: boolean
          require_one_option: boolean
          require_passport: boolean
          require_photo: boolean
          tshirt_size_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coaching_amount?: number | null
          coaching_label?: string | null
          coaching_pricing_mode?: string
          coaching_product_id?: string | null
          coaching_required?: boolean
          created_at?: string
          display_order?: number
          extra_lines?: NonNullable<Json>
          gst_inclusive?: boolean
          id?: string
          indemnity_clause?: string | null
          indemnity_template_name?: string | null
          indemnity_template_url?: string | null
          is_active?: boolean
          name: string
          registration_deadline?: string | null
          require_grading_card?: boolean
          require_indemnity_form?: boolean
          require_one_option?: boolean
          require_passport?: boolean
          require_photo?: boolean
          tshirt_size_enabled?: boolean
          updated_at?: string
        }
        Update: {
          coaching_amount?: number | null
          coaching_label?: string | null
          coaching_pricing_mode?: string
          coaching_product_id?: string | null
          coaching_required?: boolean
          created_at?: string
          display_order?: number
          extra_lines?: NonNullable<Json>
          gst_inclusive?: boolean
          id?: string
          indemnity_clause?: string | null
          indemnity_template_name?: string | null
          indemnity_template_url?: string | null
          is_active?: boolean
          name?: string
          registration_deadline?: string | null
          require_grading_card?: boolean
          require_indemnity_form?: boolean
          require_one_option?: boolean
          require_passport?: boolean
          require_photo?: boolean
          tshirt_size_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_events_coaching_product_id_fkey"
            columns: ["coaching_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_extra_line_presets: {
        Row: {
          created_at: string
          default_amount: number
          display_order: number
          id: string
          is_active: boolean
          name: string
          requires_weight: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_amount?: number
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          requires_weight?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_amount?: number
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          requires_weight?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      competition_payment_submissions: {
        Row: {
          amount: number | null
          amount_net: number | null
          branch_id: string
          category_product_ids: string[]
          certificate_url: string | null
          client_ref: string | null
          coaching_amount: number | null
          coaching_label: string | null
          coaching_product_id: string | null
          competition_at: string | null
          court: string | null
          created_at: string
          credit_applied: number
          current_belt: string | null
          date_of_birth: string | null
          display_name: string | null
          email: string | null
          event_id: string | null
          extra_lines: NonNullable<Json>
          first_name: string
          gender: string | null
          grading_card_urls: string[]
          gst_amount: number | null
          id: string
          indemnity_form_url: string | null
          last_name: string
          matched_invoice_id: string | null
          matched_student_id: string | null
          notes: string | null
          passport_url: string | null
          payment_method: string
          photo_url: string | null
          poomsae_1: string | null
          poomsae_2: string | null
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string
          reference_number: string
          registered: boolean
          reporting_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          signature_url: string | null
          status: string
          tshirt_size: string | null
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          amount_net?: number | null
          branch_id: string
          category_product_ids?: string[]
          certificate_url?: string | null
          client_ref?: string | null
          coaching_amount?: number | null
          coaching_label?: string | null
          coaching_product_id?: string | null
          competition_at?: string | null
          court?: string | null
          created_at?: string
          credit_applied?: number
          current_belt?: string | null
          date_of_birth?: string | null
          display_name?: string | null
          email?: string | null
          event_id?: string | null
          extra_lines?: NonNullable<Json>
          first_name: string
          gender?: string | null
          grading_card_urls?: string[]
          gst_amount?: number | null
          id?: string
          indemnity_form_url?: string | null
          last_name: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          passport_url?: string | null
          payment_method: string
          photo_url?: string | null
          poomsae_1?: string | null
          poomsae_2?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url: string
          reference_number?: string
          registered?: boolean
          reporting_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_url?: string | null
          status?: string
          tshirt_size?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          amount?: number | null
          amount_net?: number | null
          branch_id?: string
          category_product_ids?: string[]
          certificate_url?: string | null
          client_ref?: string | null
          coaching_amount?: number | null
          coaching_label?: string | null
          coaching_product_id?: string | null
          competition_at?: string | null
          court?: string | null
          created_at?: string
          credit_applied?: number
          current_belt?: string | null
          date_of_birth?: string | null
          display_name?: string | null
          email?: string | null
          event_id?: string | null
          extra_lines?: NonNullable<Json>
          first_name?: string
          gender?: string | null
          grading_card_urls?: string[]
          gst_amount?: number | null
          id?: string
          indemnity_form_url?: string | null
          last_name?: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          passport_url?: string | null
          payment_method?: string
          photo_url?: string | null
          poomsae_1?: string | null
          poomsae_2?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string
          reference_number?: string
          registered?: boolean
          reporting_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_url?: string | null
          status?: string
          tshirt_size?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "competition_payment_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_payment_submissions_coaching_product_id_fkey"
            columns: ["coaching_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_payment_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "competition_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_payment_submissions_matched_invoice_id_fkey"
            columns: ["matched_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_payment_submissions_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      deductions: {
        Row: {
          amount: number
          created_at: string | null
          employee_id: string | null
          id: number
          name: string
          type: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          employee_id?: string | null
          id?: number
          name: string
          type?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          employee_id?: string | null
          id?: number
          name?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          ai_suggestion: Json | null
          branch_id: string | null
          created_at: string
          custom_label: string | null
          document_level: string | null
          document_type: string
          extracted_data: Json | null
          file_mime: string | null
          file_name: string
          file_path: string
          file_size_bytes: number | null
          file_url: string
          id: string
          linked_id: string | null
          linked_type: string | null
          match_confidence: number | null
          match_status: string
          notes: string | null
          updated_at: string
          uploaded_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          ai_suggestion?: Json | null
          branch_id?: string | null
          created_at?: string
          custom_label?: string | null
          document_level?: string | null
          document_type: string
          extracted_data?: Json | null
          file_mime?: string | null
          file_name: string
          file_path: string
          file_size_bytes?: number | null
          file_url: string
          id?: string
          linked_id?: string | null
          linked_type?: string | null
          match_confidence?: number | null
          match_status?: string
          notes?: string | null
          updated_at?: string
          uploaded_by_email?: string | null
        }
        Update: {
          ai_suggestion?: Json | null
          branch_id?: string | null
          created_at?: string
          custom_label?: string | null
          document_level?: string | null
          document_type?: string
          extracted_data?: Json | null
          file_mime?: string | null
          file_name?: string
          file_path?: string
          file_size_bytes?: number | null
          file_url?: string
          id?: string
          linked_id?: string | null
          linked_type?: string | null
          match_confidence?: number | null
          match_status?: string
          notes?: string | null
          updated_at?: string
          uploaded_by_email?: string | null
        }
        Relationships: []
      }
      education_resources: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          file_urls: Json | null
          id: string
          is_active: boolean | null
          links: Json | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_urls?: Json | null
          id?: string
          is_active?: boolean | null
          links?: Json | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_urls?: Json | null
          id?: string
          is_active?: boolean | null
          links?: Json | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_allowance_changes: {
        Row: {
          amount: number
          baseline: boolean
          change_order: number
          created_at: string
          created_by: string | null
          effective_month: string
          employee_id: string
          id: string
          name: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          baseline?: boolean
          change_order?: never
          created_at?: string
          created_by?: string | null
          effective_month: string
          employee_id: string
          id?: string
          name: string
          scope: string
          updated_at?: string
        }
        Update: {
          amount?: number
          baseline?: boolean
          change_order?: never
          created_at?: string
          created_by?: string | null
          effective_month?: string
          employee_id?: string
          id?: string
          name?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_allowance_changes_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_allowance_changes_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_branch_access: {
        Row: {
          branch_id: string
          can_approve_changes: boolean | null
          can_view_dashboard: boolean | null
          created_at: string | null
          employee_id: string
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          can_approve_changes?: boolean | null
          can_view_dashboard?: boolean | null
          created_at?: string | null
          employee_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          branch_id?: string
          can_approve_changes?: boolean | null
          can_view_dashboard?: boolean | null
          created_at?: string | null
          employee_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_branch_access_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_branch_access_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_branch_access_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_casual_pay_settings: {
        Row: {
          basic_hourly_rate: number
          basis: string
          comparison_leave_days: number
          comparison_reviewed: boolean
          contract_leave_days: number
          created_at: string
          created_by: string | null
          effective_month: string
          employee_id: string
          full_time_day_hours: number
          full_time_weekly_hours: number
          gross_hourly_rate: number
          id: string
          opening_leave_hours: number | null
          salary: number | null
          start_date: string
          updated_at: string
          weekly_hours: number
        }
        ComputedFields: never
        Insert: {
          basic_hourly_rate: number
          basis: string
          comparison_leave_days: number
          comparison_reviewed: boolean
          contract_leave_days?: number
          created_at?: string
          created_by?: string | null
          effective_month: string
          employee_id: string
          full_time_day_hours: number
          full_time_weekly_hours: number
          gross_hourly_rate: number
          id?: string
          opening_leave_hours?: number | null
          salary?: number | null
          start_date: string
          updated_at?: string
          weekly_hours: number
        }
        Update: {
          basic_hourly_rate?: number
          basis?: string
          comparison_leave_days?: number
          comparison_reviewed?: boolean
          contract_leave_days?: number
          created_at?: string
          created_by?: string | null
          effective_month?: string
          employee_id?: string
          full_time_day_hours?: number
          full_time_weekly_hours?: number
          gross_hourly_rate?: number
          id?: string
          opening_leave_hours?: number | null
          salary?: number | null
          start_date?: string
          updated_at?: string
          weekly_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_casual_pay_settings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_casual_pay_settings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_invoice_access: {
        Row: {
          branch_id: string
          can_create: boolean | null
          can_delete: boolean | null
          can_edit: boolean | null
          created_at: string | null
          created_by: string | null
          employee_id: string
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          can_create?: boolean | null
          can_delete?: boolean | null
          can_edit?: boolean | null
          created_at?: string | null
          created_by?: string | null
          employee_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          branch_id?: string
          can_create?: boolean | null
          can_delete?: boolean | null
          can_edit?: boolean | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      employee_page_access: {
        Row: {
          apply_leave: boolean | null
          cctv_monitoring: boolean | null
          created_at: string | null
          employee_id: string | null
          id: number
          my_attendance: boolean | null
          payslips: boolean | null
          profile: boolean | null
          slot_booking_employee: boolean | null
          social_media: boolean | null
          submit_claim: boolean | null
        }
        ComputedFields: never
        Insert: {
          apply_leave?: boolean | null
          cctv_monitoring?: boolean | null
          created_at?: string | null
          employee_id?: string | null
          id?: number
          my_attendance?: boolean | null
          payslips?: boolean | null
          profile?: boolean | null
          slot_booking_employee?: boolean | null
          social_media?: boolean | null
          submit_claim?: boolean | null
        }
        Update: {
          apply_leave?: boolean | null
          cctv_monitoring?: boolean | null
          created_at?: string | null
          employee_id?: string | null
          id?: number
          my_attendance?: boolean | null
          payslips?: boolean | null
          profile?: boolean | null
          slot_booking_employee?: boolean | null
          social_media?: boolean | null
          submit_claim?: boolean | null
        }
        Relationships: []
      }
      employee_salary_changes: {
        Row: {
          created_at: string
          created_by: string
          effective_month: string
          employee_id: string
          id: string
          salary: number
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          effective_month: string
          employee_id: string
          id?: string
          salary: number
          start_date: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          effective_month?: string
          employee_id?: string
          id?: string
          salary?: number
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_salary_changes_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_salary_changes_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_types: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          additional_wages_default: number | null
          address: string | null
          agency_fund_amount: number | null
          bank_account: string
          bank_name: string
          base_salary: number | null
          cpf_contribution_type: string | null
          created_at: string | null
          date_of_birth: string
          department: string | null
          display_name: string | null
          email: string | null
          first_name: string
          hourly_rate: number | null
          id: string
          join_date: string | null
          last_name: string | null
          name: string
          nric: string
          payment_type: string | null
          payroll_working_days: number[] | null
          phone: string | null
          position: string | null
          pr_start_date: string | null
          qualifications: Json | null
          residency_status: string
          resign_date: string | null
          sdl_payable: boolean
          security_pin: string | null
          self_help_group: string | null
          type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          additional_wages_default?: number | null
          address?: string | null
          agency_fund_amount?: number | null
          bank_account: string
          bank_name: string
          base_salary?: number | null
          cpf_contribution_type?: string | null
          created_at?: string | null
          date_of_birth: string
          department?: string | null
          display_name?: string | null
          email?: string | null
          first_name: string
          hourly_rate?: number | null
          id: string
          join_date?: string | null
          last_name?: string | null
          name: string
          nric: string
          payment_type?: string | null
          payroll_working_days?: number[] | null
          phone?: string | null
          position?: string | null
          pr_start_date?: string | null
          qualifications?: Json | null
          residency_status: string
          resign_date?: string | null
          sdl_payable?: boolean
          security_pin?: string | null
          self_help_group?: string | null
          type: string
          updated_at?: string | null
        }
        Update: {
          additional_wages_default?: number | null
          address?: string | null
          agency_fund_amount?: number | null
          bank_account?: string
          bank_name?: string
          base_salary?: number | null
          cpf_contribution_type?: string | null
          created_at?: string | null
          date_of_birth?: string
          department?: string | null
          display_name?: string | null
          email?: string | null
          first_name?: string
          hourly_rate?: number | null
          id?: string
          join_date?: string | null
          last_name?: string | null
          name?: string
          nric?: string
          payment_type?: string | null
          payroll_working_days?: number[] | null
          phone?: string | null
          position?: string | null
          pr_start_date?: string | null
          qualifications?: Json | null
          residency_status?: string
          resign_date?: string | null
          sdl_payable?: boolean
          security_pin?: string | null
          self_help_group?: string | null
          type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      entitlements: {
        Row: {
          belt_level_scope: string | null
          branch_scope: string | null
          branch_scopes: string[] | null
          class_type_scope: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean | null
          notes: string | null
          product_id: string | null
          sessions_remaining: number | null
          sessions_total: number
          sessions_used: number
          source_id: string | null
          source_type: string
          student_id: string
          updated_at: string
          updated_by: string | null
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          belt_level_scope?: string | null
          branch_scope?: string | null
          branch_scopes?: string[] | null
          class_type_scope?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          notes?: string | null
          product_id?: string | null
          sessions_remaining?: never
          sessions_total?: number
          sessions_used?: number
          source_id?: string | null
          source_type: string
          student_id: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          belt_level_scope?: string | null
          branch_scope?: string | null
          branch_scopes?: string[] | null
          class_type_scope?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          notes?: string | null
          product_id?: string | null
          sessions_remaining?: never
          sessions_total?: number
          sessions_used?: number
          source_id?: string | null
          source_type?: string
          student_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      failed_login_attempts: {
        Row: {
          attempt_time: string | null
          email: string
          id: string
          ip_address: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_time?: string | null
          email: string
          id?: string
          ip_address?: string | null
        }
        Update: {
          attempt_time?: string | null
          email?: string
          id?: string
          ip_address?: string | null
        }
        Relationships: []
      }
      grading_branch_score_settings: {
        Row: {
          branch_id: string
          extra_fields: string[]
          hide_body_metrics: boolean
          print_scorecard: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          extra_fields?: string[]
          hide_body_metrics?: boolean
          print_scorecard?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          extra_fields?: string[]
          hide_body_metrics?: boolean
          print_scorecard?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      grading_deletion_requests: {
        Row: {
          created_at: string
          id: string
          reason: string | null
          registration_id: string
          requested_by: string
          requested_by_email: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string | null
          registration_id: string
          requested_by: string
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id: string
          student_name: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string | null
          registration_id?: string
          requested_by?: string
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "grading_deletion_requests_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "grading_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      grading_override_log: {
        Row: {
          branch_id: string | null
          created_at: string
          id: string
          paid_weeks: number | null
          password_label: string | null
          registration_id: string | null
          removed_at: string | null
          seen_at: string | null
          seen_by: string | null
          student_id: string
          term_id: string | null
          term_weeks: number | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          id?: string
          paid_weeks?: number | null
          password_label?: string | null
          registration_id?: string | null
          removed_at?: string | null
          seen_at?: string | null
          seen_by?: string | null
          student_id: string
          term_id?: string | null
          term_weeks?: number | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          id?: string
          paid_weeks?: number | null
          password_label?: string | null
          registration_id?: string | null
          removed_at?: string | null
          seen_at?: string | null
          seen_by?: string | null
          student_id?: string
          term_id?: string | null
          term_weeks?: number | null
        }
        Relationships: []
      }
      grading_payment_submissions: {
        Row: {
          amount: number | null
          amount_net: number | null
          awaiting_next_slot: boolean
          branch_id: string
          client_ref: string | null
          created_at: string
          current_belt: string | null
          date_of_birth: string
          display_name: string | null
          email: string | null
          first_name: string
          gst_amount: number | null
          id: string
          last_name: string
          matched_invoice_id: string | null
          matched_student_id: string | null
          notes: string | null
          original_resolved_slot_id: string | null
          payment_method: string
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string | null
          reference_number: string | null
          remark: string | null
          resolved_grading_slot_id: string | null
          resolved_product_id: string | null
          result: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          amount_net?: number | null
          awaiting_next_slot?: boolean
          branch_id: string
          client_ref?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth: string
          display_name?: string | null
          email?: string | null
          first_name: string
          gst_amount?: number | null
          id?: string
          last_name: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          original_resolved_slot_id?: string | null
          payment_method?: string
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          remark?: string | null
          resolved_grading_slot_id?: string | null
          resolved_product_id?: string | null
          result?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          amount_net?: number | null
          awaiting_next_slot?: boolean
          branch_id?: string
          client_ref?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string
          display_name?: string | null
          email?: string | null
          first_name?: string
          gst_amount?: number | null
          id?: string
          last_name?: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          original_resolved_slot_id?: string | null
          payment_method?: string
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          remark?: string | null
          resolved_grading_slot_id?: string | null
          resolved_product_id?: string | null
          result?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "grading_payment_submissions_matched_invoice_id_fkey"
            columns: ["matched_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_payment_submissions_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_payment_submissions_resolved_grading_slot_id_fkey"
            columns: ["resolved_grading_slot_id"]
            isOneToOne: false
            referencedRelation: "grading_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_payment_submissions_resolved_product_id_fkey"
            columns: ["resolved_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      grading_registrations: {
        Row: {
          awaiting_next_slot: boolean
          branch_id: string | null
          certificate_ii_issued: boolean | null
          certificate_issued: boolean | null
          created_at: string | null
          created_by: string | null
          current_belt: string
          display_name: string | null
          duplicate_override_by: string | null
          duplicate_override_reason: string | null
          fee_override: boolean
          grading_slot_id: string | null
          id: string
          invoice_item_id: string | null
          notes: string | null
          original_grading_slot_id: string | null
          original_term_id: string | null
          ready_for_grading: boolean | null
          remark: string | null
          result: string | null
          result_manual_override: boolean
          scorecard: NonNullable<Json>
          student_id: string
          target_belt: string
          term_id: string | null
        }
        ComputedFields: never
        Insert: {
          awaiting_next_slot?: boolean
          branch_id?: string | null
          certificate_ii_issued?: boolean | null
          certificate_issued?: boolean | null
          created_at?: string | null
          created_by?: string | null
          current_belt: string
          display_name?: string | null
          duplicate_override_by?: string | null
          duplicate_override_reason?: string | null
          fee_override?: boolean
          grading_slot_id?: string | null
          id?: string
          invoice_item_id?: string | null
          notes?: string | null
          original_grading_slot_id?: string | null
          original_term_id?: string | null
          ready_for_grading?: boolean | null
          remark?: string | null
          result?: string | null
          result_manual_override?: boolean
          scorecard?: NonNullable<Json>
          student_id: string
          target_belt: string
          term_id?: string | null
        }
        Update: {
          awaiting_next_slot?: boolean
          branch_id?: string | null
          certificate_ii_issued?: boolean | null
          certificate_issued?: boolean | null
          created_at?: string | null
          created_by?: string | null
          current_belt?: string
          display_name?: string | null
          duplicate_override_by?: string | null
          duplicate_override_reason?: string | null
          fee_override?: boolean
          grading_slot_id?: string | null
          id?: string
          invoice_item_id?: string | null
          notes?: string | null
          original_grading_slot_id?: string | null
          original_term_id?: string | null
          ready_for_grading?: boolean | null
          remark?: string | null
          result?: string | null
          result_manual_override?: boolean
          scorecard?: NonNullable<Json>
          student_id?: string
          target_belt?: string
          term_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grading_registrations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_registrations_grading_slot_id_fkey"
            columns: ["grading_slot_id"]
            isOneToOne: false
            referencedRelation: "grading_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_registrations_invoice_item_id_fkey"
            columns: ["invoice_item_id"]
            isOneToOne: false
            referencedRelation: "invoice_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_registrations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grading_registrations_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      grading_slot_score_settings: {
        Row: {
          extra_fields: string[]
          hide_body_metrics: boolean
          print_scorecard: boolean
          slot_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          extra_fields?: string[]
          hide_body_metrics?: boolean
          print_scorecard?: boolean
          slot_id: string
          updated_at?: string
        }
        Update: {
          extra_fields?: string[]
          hide_body_metrics?: boolean
          print_scorecard?: boolean
          slot_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      grading_slots: {
        Row: {
          available_branch_ids: string[] | null
          belt_levels: string[] | null
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          end_time: string | null
          examiner_name: string | null
          grading_date: string
          grading_product_ids: string[] | null
          grading_term: number | null
          grading_year: number | null
          id: string
          is_hidden: boolean
          location: string | null
          max_age: number | null
          max_capacity: number | null
          min_age: number | null
          notes: string | null
          slot_kind: string
          start_time: string | null
          status: string | null
          title: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          available_branch_ids?: string[] | null
          belt_levels?: string[] | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          end_time?: string | null
          examiner_name?: string | null
          grading_date: string
          grading_product_ids?: string[] | null
          grading_term?: number | null
          grading_year?: number | null
          id?: string
          is_hidden?: boolean
          location?: string | null
          max_age?: number | null
          max_capacity?: number | null
          min_age?: number | null
          notes?: string | null
          slot_kind?: string
          start_time?: string | null
          status?: string | null
          title?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          available_branch_ids?: string[] | null
          belt_levels?: string[] | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          end_time?: string | null
          examiner_name?: string | null
          grading_date?: string
          grading_product_ids?: string[] | null
          grading_term?: number | null
          grading_year?: number | null
          id?: string
          is_hidden?: boolean
          location?: string | null
          max_age?: number | null
          max_capacity?: number | null
          min_age?: number | null
          notes?: string | null
          slot_kind?: string
          start_time?: string | null
          status?: string | null
          title?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grading_slots_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      grading_term_scorecard_columns: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          label: string
          position: number
          term_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          label: string
          position?: number
          term_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          label?: string
          position?: number
          term_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      guards_branch_products: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          is_available: boolean
          item_key: string
          price_override: number | null
          product_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          is_available?: boolean
          item_key: string
          price_override?: number | null
          product_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          is_available?: boolean
          item_key?: string
          price_override?: number | null
          product_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guards_branch_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      guards_purchases: {
        Row: {
          branch_id: string | null
          client_ref: string | null
          collected: boolean
          collected_at: string | null
          collected_by: string | null
          collected_items: NonNullable<Json>
          collected_signature_url: string | null
          created_at: string
          current_belt: string | null
          date_of_birth: string | null
          email: string | null
          first_name: string
          gender: string | null
          gst_amount: number
          id: string
          invoice_id: string | null
          items: NonNullable<Json>
          last_name: string
          matched_student_id: string | null
          notes: string | null
          payment_method: string | null
          phone: string | null
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string | null
          reference_number: string | null
          sale_status: string
          subtotal: number
          total: number
          updated_at: string
          variant_selections: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          client_ref?: string | null
          collected?: boolean
          collected_at?: string | null
          collected_by?: string | null
          collected_items?: NonNullable<Json>
          collected_signature_url?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          email?: string | null
          first_name: string
          gender?: string | null
          gst_amount?: number
          id?: string
          invoice_id?: string | null
          items?: NonNullable<Json>
          last_name: string
          matched_student_id?: string | null
          notes?: string | null
          payment_method?: string | null
          phone?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          sale_status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          variant_selections?: NonNullable<Json>
        }
        Update: {
          branch_id?: string | null
          client_ref?: string | null
          collected?: boolean
          collected_at?: string | null
          collected_by?: string | null
          collected_items?: NonNullable<Json>
          collected_signature_url?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          email?: string | null
          first_name?: string
          gender?: string | null
          gst_amount?: number
          id?: string
          invoice_id?: string | null
          items?: NonNullable<Json>
          last_name?: string
          matched_student_id?: string | null
          notes?: string | null
          payment_method?: string | null
          phone?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          sale_status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          variant_selections?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "guards_purchases_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guards_purchases_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guards_purchases_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      hello_membership_adjustments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          item_id: string
          session_id: string
          tax: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          item_id: string
          session_id: string
          tax: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          item_id?: string
          session_id?: string
          tax?: number
        }
        Relationships: [
          {
            foreignKeyName: "hello_membership_adjustments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      hello_prepay_adjustments: {
        Row: {
          added_item_ids: string[]
          before_invoice: NonNullable<Json>
          created_at: string
          id: string
          invoice_id: string
          removed_items: NonNullable<Json>
          session_id: string
        }
        ComputedFields: never
        Insert: {
          added_item_ids?: string[]
          before_invoice: NonNullable<Json>
          created_at?: string
          id?: string
          invoice_id: string
          removed_items?: NonNullable<Json>
          session_id: string
        }
        Update: {
          added_item_ids?: string[]
          before_invoice?: NonNullable<Json>
          created_at?: string
          id?: string
          invoice_id?: string
          removed_items?: NonNullable<Json>
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hello_prepay_adjustments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          cost_per_unit: number | null
          created_at: string
          created_by: string | null
          id: string
          location_id: string
          product_id: string
          quantity_on_hand: number
          quantity_reserved: number
          reorder_point: number | null
          reorder_quantity: number | null
          size_variant: string | null
          updated_at: string
          updated_by: string | null
          variant_combination: Json | null
        }
        ComputedFields: never
        Insert: {
          cost_per_unit?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          location_id: string
          product_id: string
          quantity_on_hand?: number
          quantity_reserved?: number
          reorder_point?: number | null
          reorder_quantity?: number | null
          size_variant?: string | null
          updated_at?: string
          updated_by?: string | null
          variant_combination?: Json | null
        }
        Update: {
          cost_per_unit?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string
          product_id?: string
          quantity_on_hand?: number
          quantity_reserved?: number
          reorder_point?: number | null
          reorder_quantity?: number | null
          size_variant?: string | null
          updated_at?: string
          updated_by?: string | null
          variant_combination?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_locations: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          location_id: string
          movement_date: string | null
          movement_type: string
          notes: string | null
          product_id: string
          quantity_delta: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          size_variant: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id: string
          movement_date?: string | null
          movement_type: string
          notes?: string | null
          product_id: string
          quantity_delta: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          size_variant?: string | null
          unit_cost?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string
          movement_date?: string | null
          movement_type?: string
          notes?: string | null
          product_id?: string
          quantity_delta?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          size_variant?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_orders: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          location_id: string
          notes: string | null
          order_number: string
          product_id: string
          quantity: number
          received_at: string | null
          requested_by: string
          requested_by_email: string | null
          size_variant: string | null
          status: string
          total_cost: number | null
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          location_id: string
          notes?: string | null
          order_number: string
          product_id: string
          quantity: number
          received_at?: string | null
          requested_by: string
          requested_by_email?: string | null
          size_variant?: string | null
          status?: string
          total_cost?: never
          unit_cost: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          location_id?: string
          notes?: string | null
          order_number?: string
          product_id?: string
          quantity?: number
          received_at?: string | null
          requested_by?: string
          requested_by_email?: string | null
          size_variant?: string | null
          status?: string
          total_cost?: never
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transfer_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          from_branch_id: string
          id: string
          product_id: string
          quantity: number
          reason: string | null
          requested_by: string
          size_variant: string | null
          status: string
          to_branch_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          from_branch_id: string
          id?: string
          product_id: string
          quantity: number
          reason?: string | null
          requested_by: string
          size_variant?: string | null
          status?: string
          to_branch_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          from_branch_id?: string
          id?: string
          product_id?: string
          quantity?: number
          reason?: string | null
          requested_by?: string
          size_variant?: string | null
          status?: string
          to_branch_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transfer_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_action_requests: {
        Row: {
          action_type: string
          created_at: string
          id: string
          invoice_id: string | null
          invoice_number: string | null
          rejection_reason: string | null
          request_data: NonNullable<Json>
          requested_by: string | null
          requested_by_email: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_name: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          rejection_reason?: string | null
          request_data?: NonNullable<Json>
          requested_by?: string | null
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_name?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          rejection_reason?: string | null
          request_data?: NonNullable<Json>
          requested_by?: string | null
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_action_requests_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_change_logs: {
        Row: {
          action: string
          changed_by: string | null
          changed_by_email: string | null
          changes: Json | null
          created_at: string
          field_name: string | null
          id: string
          invoice_id: string
          ip_address: string | null
          new_value: string | null
          old_value: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by?: string | null
          changed_by_email?: string | null
          changes?: Json | null
          created_at?: string
          field_name?: string | null
          id?: string
          invoice_id: string
          ip_address?: string | null
          new_value?: string | null
          old_value?: string | null
        }
        Update: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changes?: Json | null
          created_at?: string
          field_name?: string | null
          id?: string
          invoice_id?: string
          ip_address?: string | null
          new_value?: string | null
          old_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_change_logs_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_deletion_requests: {
        Row: {
          created_at: string
          credit_amount: number | null
          id: string
          invoice_id: string | null
          invoice_number: string | null
          invoice_total: number | null
          reason: string | null
          refund_choice: string | null
          requested_by: string
          requested_by_email: string | null
          requested_refund_choice: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string | null
          student_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_amount?: number | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          invoice_total?: number | null
          reason?: string | null
          refund_choice?: string | null
          requested_by: string
          requested_by_email?: string | null
          requested_refund_choice?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string | null
          student_name?: string | null
        }
        Update: {
          created_at?: string
          credit_amount?: number | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          invoice_total?: number | null
          reason?: string | null
          refund_choice?: string | null
          requested_by?: string
          requested_by_email?: string | null
          requested_refund_choice?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string | null
          student_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_deletion_requests_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_discount_approvals: {
        Row: {
          approval_reason: string | null
          branch_name: string | null
          created_at: string
          id: string
          invoice_data: NonNullable<Json>
          item_count: number
          rejection_reason: string | null
          requested_by: string | null
          requested_by_email: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_name: string
          total_amount: number
          total_discount: number
        }
        ComputedFields: never
        Insert: {
          approval_reason?: string | null
          branch_name?: string | null
          created_at?: string
          id?: string
          invoice_data: NonNullable<Json>
          item_count?: number
          rejection_reason?: string | null
          requested_by?: string | null
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_name: string
          total_amount?: number
          total_discount?: number
        }
        Update: {
          approval_reason?: string | null
          branch_name?: string | null
          created_at?: string
          id?: string
          invoice_data?: NonNullable<Json>
          item_count?: number
          rejection_reason?: string | null
          requested_by?: string | null
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_name?: string
          total_amount?: number
          total_discount?: number
        }
        Relationships: []
      }
      invoice_discount_override_log: {
        Row: {
          branch_id: string | null
          created_at: string
          discount_amount: number | null
          id: string
          invoice_id: string | null
          password_label: string | null
          product_name: string | null
          reason: string | null
          seen_at: string | null
          seen_by: string | null
          student_id: string | null
          term_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          discount_amount?: number | null
          id?: string
          invoice_id?: string | null
          password_label?: string | null
          product_name?: string | null
          reason?: string | null
          seen_at?: string | null
          seen_by?: string | null
          student_id?: string | null
          term_id?: string | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          discount_amount?: number | null
          id?: string
          invoice_id?: string | null
          password_label?: string | null
          product_name?: string | null
          reason?: string | null
          seen_at?: string | null
          seen_by?: string | null
          student_id?: string | null
          term_id?: string | null
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          invoice_id: string
          metadata: Json | null
          product_id: string
          quantity: number
          size_variant: string | null
          tax_amount: number
          tax_rate: number
          total_amount: number
          unit_price: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          invoice_id: string
          metadata?: Json | null
          product_id: string
          quantity?: number
          size_variant?: string | null
          tax_amount?: number
          tax_rate?: number
          total_amount: number
          unit_price: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          invoice_id?: string
          metadata?: Json | null
          product_id?: string
          quantity?: number
          size_variant?: string | null
          tax_amount?: number
          tax_rate?: number
          total_amount?: number
          unit_price?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_templates: {
        Row: {
          bank_transfer_info: string | null
          branch_id: string | null
          country: string | null
          created_at: string
          created_by: string | null
          default_internal_notes: string | null
          default_notes: string | null
          default_payment_terms_days: number | null
          description: string | null
          footer_text: string | null
          id: string
          is_active: boolean | null
          letterhead_url: string | null
          logo_url: string | null
          name: string
          paynow_name: string | null
          paynow_qr_url: string | null
          paynow_uen: string | null
          template_items: Json | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bank_transfer_info?: string | null
          branch_id?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_internal_notes?: string | null
          default_notes?: string | null
          default_payment_terms_days?: number | null
          description?: string | null
          footer_text?: string | null
          id?: string
          is_active?: boolean | null
          letterhead_url?: string | null
          logo_url?: string | null
          name: string
          paynow_name?: string | null
          paynow_qr_url?: string | null
          paynow_uen?: string | null
          template_items?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bank_transfer_info?: string | null
          branch_id?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_internal_notes?: string | null
          default_notes?: string | null
          default_payment_terms_days?: number | null
          description?: string | null
          footer_text?: string | null
          id?: string
          is_active?: boolean | null
          letterhead_url?: string | null
          logo_url?: string | null
          name?: string
          paynow_name?: string | null
          paynow_qr_url?: string | null
          paynow_uen?: string | null
          template_items?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount_paid: number
          balance_due: number
          branch_id: string | null
          created_at: string
          created_by: string | null
          customer_category: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          customer_reference: string | null
          customer_type: string
          discount_amount: number
          due_date: string | null
          id: string
          internal_notes: string | null
          invoice_number: string
          issue_date: string | null
          issued_at_branch: string | null
          notes: string | null
          payment_terms_days: number | null
          refunded_amount: number
          status: string | null
          student_id: string | null
          subtotal: number
          tax_amount: number
          total_amount: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance_due?: number
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_category?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_reference?: string | null
          customer_type?: string
          discount_amount?: number
          due_date?: string | null
          id?: string
          internal_notes?: string | null
          invoice_number: string
          issue_date?: string | null
          issued_at_branch?: string | null
          notes?: string | null
          payment_terms_days?: number | null
          refunded_amount?: number
          status?: string | null
          student_id?: string | null
          subtotal?: number
          tax_amount?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_paid?: number
          balance_due?: number
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_category?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_reference?: string | null
          customer_type?: string
          discount_amount?: number
          due_date?: string | null
          id?: string
          internal_notes?: string | null
          invoice_number?: string
          issue_date?: string | null
          issued_at_branch?: string | null
          notes?: string | null
          payment_terms_days?: number | null
          refunded_amount?: number
          status?: string | null
          student_id?: string | null
          subtotal?: number
          tax_amount?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_encashment_config: {
        Row: {
          created_at: string
          employee_id: string
          encashment_rate_per_day: number
          id: string
          is_active: boolean
          max_encashable_days: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          encashment_rate_per_day?: number
          id?: string
          is_active?: boolean
          max_encashable_days?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          encashment_rate_per_day?: number
          id?: string
          is_active?: boolean
          max_encashable_days?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_encashment_config_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_encashment_config_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_encashment_records: {
        Row: {
          agreement_confirmed: boolean | null
          created_at: string
          employee_id: string
          encashed_days: number
          id: string
          payment_period: string | null
          payroll_month: string | null
          payroll_year: number | null
          processed_by: string | null
          processed_date: string | null
          quantity: number | null
          quantity_unit: string | null
          rate_per_day: number
          reason: string | null
          reviewed_rate: number | null
          status: string
          total_encashment_amount: number
          unused_leave_days: number
          updated_at: string
          wage_type: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          agreement_confirmed?: boolean | null
          created_at?: string
          employee_id: string
          encashed_days?: number
          id?: string
          payment_period?: string | null
          payroll_month?: string | null
          payroll_year?: number | null
          processed_by?: string | null
          processed_date?: string | null
          quantity?: number | null
          quantity_unit?: string | null
          rate_per_day?: number
          reason?: string | null
          reviewed_rate?: number | null
          status?: string
          total_encashment_amount?: number
          unused_leave_days?: number
          updated_at?: string
          wage_type?: string | null
          year: number
        }
        Update: {
          agreement_confirmed?: boolean | null
          created_at?: string
          employee_id?: string
          encashed_days?: number
          id?: string
          payment_period?: string | null
          payroll_month?: string | null
          payroll_year?: number | null
          processed_by?: string | null
          processed_date?: string | null
          quantity?: number | null
          quantity_unit?: string | null
          rate_per_day?: number
          reason?: string | null
          reviewed_rate?: number | null
          status?: string
          total_encashment_amount?: number
          unused_leave_days?: number
          updated_at?: string
          wage_type?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_encashment_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_encashment_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          applied_date: string | null
          created_at: string | null
          days_requested: number
          employee_id: string | null
          end_date: string
          hours_per_day: number | null
          id: number
          leave_hours: number | null
          medical_certificate: string | null
          pay_basis: string | null
          payroll_leave_amount: number | null
          reason: string | null
          reviewed_by: string | null
          reviewed_date: string | null
          start_date: string
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          applied_date?: string | null
          created_at?: string | null
          days_requested: number
          employee_id?: string | null
          end_date: string
          hours_per_day?: number | null
          id?: number
          leave_hours?: number | null
          medical_certificate?: string | null
          pay_basis?: string | null
          payroll_leave_amount?: number | null
          reason?: string | null
          reviewed_by?: string | null
          reviewed_date?: string | null
          start_date: string
          status?: string
          type: string
        }
        Update: {
          applied_date?: string | null
          created_at?: string | null
          days_requested?: number
          employee_id?: string | null
          end_date?: string
          hours_per_day?: number | null
          id?: number
          leave_hours?: number | null
          medical_certificate?: string | null
          pay_basis?: string | null
          payroll_leave_amount?: number | null
          reason?: string | null
          reviewed_by?: string | null
          reviewed_date?: string | null
          start_date?: string
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_types: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          max_days: number
          name: string
          requires_documents: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_days?: number
          name: string
          requires_documents?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_days?: number
          name?: string
          requires_documents?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      lesson_bookings: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          branch_id: string
          cancel_requested: boolean
          class_type: string | null
          created_at: string
          created_by: string | null
          end_time: string | null
          entitlement_id: string | null
          id: string
          invoice_id: string | null
          lesson_date: string
          marked_at: string | null
          marked_by: string | null
          notes: string | null
          source: string
          start_time: string | null
          status: string
          student_id: string
          term_id: string | null
          timetable_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id: string
          cancel_requested?: boolean
          class_type?: string | null
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          entitlement_id?: string | null
          id?: string
          invoice_id?: string | null
          lesson_date: string
          marked_at?: string | null
          marked_by?: string | null
          notes?: string | null
          source?: string
          start_time?: string | null
          status?: string
          student_id: string
          term_id?: string | null
          timetable_id?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string
          cancel_requested?: boolean
          class_type?: string | null
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          entitlement_id?: string | null
          id?: string
          invoice_id?: string | null
          lesson_date?: string
          marked_at?: string | null
          marked_by?: string | null
          notes?: string | null
          source?: string
          start_time?: string | null
          status?: string
          student_id?: string
          term_id?: string | null
          timetable_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_bookings_entitlement_id_fkey"
            columns: ["entitlement_id"]
            isOneToOne: false
            referencedRelation: "entitlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_bookings_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_bookings_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_bookings_timetable_id_fkey"
            columns: ["timetable_id"]
            isOneToOne: false
            referencedRelation: "branch_timetables"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_class_types: {
        Row: {
          branch_id: string | null
          color: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      lesson_plan_activities: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          image_url: string | null
          link_url: string | null
          plan_id: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          image_url?: string | null
          link_url?: string | null
          plan_id: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          image_url?: string | null
          link_url?: string | null
          plan_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_plan_activities_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "lesson_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_plans: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          notes: string | null
          sort_order: number
          term_id: string
          title: string
          updated_at: string
          week_number: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          notes?: string | null
          sort_order?: number
          term_id: string
          title: string
          updated_at?: string
          week_number: number
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          sort_order?: number
          term_id?: string
          title?: string
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_plans_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      letter_templates: {
        Row: {
          address: string | null
          addressee_name: string | null
          body_text: string
          body_text_2: string | null
          closing_text: string
          company_name: string | null
          contact_number: string | null
          created_at: string
          created_by: string | null
          footer_text: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          salutation: string | null
          show_horizontal_line: boolean | null
          signatory_name: string | null
          signatory_position: string | null
          signature_image_url: string | null
          sort_order: number | null
          title: string
          type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          addressee_name?: string | null
          body_text: string
          body_text_2?: string | null
          closing_text: string
          company_name?: string | null
          contact_number?: string | null
          created_at?: string
          created_by?: string | null
          footer_text?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          salutation?: string | null
          show_horizontal_line?: boolean | null
          signatory_name?: string | null
          signatory_position?: string | null
          signature_image_url?: string | null
          sort_order?: number | null
          title: string
          type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          addressee_name?: string | null
          body_text?: string
          body_text_2?: string | null
          closing_text?: string
          company_name?: string | null
          contact_number?: string | null
          created_at?: string
          created_by?: string | null
          footer_text?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          salutation?: string | null
          show_horizontal_line?: boolean | null
          signatory_name?: string | null
          signatory_position?: string | null
          signature_image_url?: string | null
          sort_order?: number | null
          title?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      limited_edition_products: {
        Row: {
          branch_ids: string[] | null
          created_at: string
          description: string | null
          designs: string[]
          ends_on: string | null
          id: string
          image_urls: string[]
          is_active: boolean
          name: string
          price: number
          product_id: string | null
          sizes: string[]
          sort_order: number
          starts_on: string | null
          stock_limit: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_ids?: string[] | null
          created_at?: string
          description?: string | null
          designs?: string[]
          ends_on?: string | null
          id?: string
          image_urls?: string[]
          is_active?: boolean
          name: string
          price?: number
          product_id?: string | null
          sizes?: string[]
          sort_order?: number
          starts_on?: string | null
          stock_limit?: number | null
          updated_at?: string
        }
        Update: {
          branch_ids?: string[] | null
          created_at?: string
          description?: string | null
          designs?: string[]
          ends_on?: string | null
          id?: string
          image_urls?: string[]
          is_active?: boolean
          name?: string
          price?: number
          product_id?: string | null
          sizes?: string[]
          sort_order?: number
          starts_on?: string | null
          stock_limit?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      location_exceptions: {
        Row: {
          created_at: string | null
          created_by: string
          employee_id: string
          enabled: boolean
          expires_at: string | null
          id: string
          reason: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by: string
          employee_id: string
          enabled?: boolean
          expires_at?: string | null
          id?: string
          reason: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          employee_id?: string
          enabled?: boolean
          expires_at?: string | null
          id?: string
          reason?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "location_exceptions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_exceptions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      monday_holiday_leave_adjustments: {
        Row: {
          bonus_days_granted: number
          employee_id: string
          granted_date: string | null
          holiday_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          bonus_days_granted?: number
          employee_id: string
          granted_date?: string | null
          holiday_id: string
          id?: string
        }
        Update: {
          bonus_days_granted?: number
          employee_id?: string
          granted_date?: string | null
          holiday_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monday_holiday_leave_adjustments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monday_holiday_leave_adjustments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monday_holiday_leave_adjustments_holiday_id_fkey"
            columns: ["holiday_id"]
            isOneToOne: false
            referencedRelation: "public_holidays"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          content: string | null
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notice_payments: {
        Row: {
          amount: number | null
          created_at: string | null
          id: string
          notice_id: string
          paid_by_email: string
          payment_method: string
          product_id: string | null
          proof_url: string | null
          reference_number: string | null
          status: string | null
          updated_at: string | null
          variant: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string | null
          id?: string
          notice_id: string
          paid_by_email: string
          payment_method: string
          product_id?: string | null
          proof_url?: string | null
          reference_number?: string | null
          status?: string | null
          updated_at?: string | null
          variant?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string | null
          id?: string
          notice_id?: string
          paid_by_email?: string
          payment_method?: string
          product_id?: string | null
          proof_url?: string | null
          reference_number?: string | null
          status?: string | null
          updated_at?: string | null
          variant?: string | null
        }
        Relationships: []
      }
      notices: {
        Row: {
          attachment_name: string | null
          attachment_url: string | null
          content: string | null
          created_at: string | null
          created_by_branch_id: string | null
          created_by_email: string
          delete_on: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          link: string | null
          payment_amount: number | null
          payment_product_id: string | null
          payment_variant: string | null
          sort_order: number
          subject: string
          target_age_max: number | null
          target_age_min: number | null
          target_belt_levels: string[] | null
          target_branches: string[] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_url?: string | null
          content?: string | null
          created_at?: string | null
          created_by_branch_id?: string | null
          created_by_email: string
          delete_on?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          link?: string | null
          payment_amount?: number | null
          payment_product_id?: string | null
          payment_variant?: string | null
          sort_order?: number
          subject: string
          target_age_max?: number | null
          target_age_min?: number | null
          target_belt_levels?: string[] | null
          target_branches?: string[] | null
          updated_at?: string | null
        }
        Update: {
          attachment_name?: string | null
          attachment_url?: string | null
          content?: string | null
          created_at?: string | null
          created_by_branch_id?: string | null
          created_by_email?: string
          delete_on?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          link?: string | null
          payment_amount?: number | null
          payment_product_id?: string | null
          payment_variant?: string | null
          sort_order?: number
          subject?: string
          target_age_max?: number | null
          target_age_min?: number | null
          target_belt_levels?: string[] | null
          target_branches?: string[] | null
          updated_at?: string | null
        }
        Relationships: []
      }
      notification_logs: {
        Row: {
          employee_id: string
          id: string
          metadata: Json | null
          sent_at: string
          template_key: string
        }
        ComputedFields: never
        Insert: {
          employee_id: string
          id?: string
          metadata?: Json | null
          sent_at?: string
          template_key: string
        }
        Update: {
          employee_id?: string
          id?: string
          metadata?: Json | null
          sent_at?: string
          template_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_seen: {
        Row: {
          kind: string
          ref_id: string
          seen_at: string
          seen_by: string | null
        }
        ComputedFields: never
        Insert: {
          kind: string
          ref_id: string
          seen_at?: string
          seen_by?: string | null
        }
        Update: {
          kind?: string
          ref_id?: string
          seen_at?: string
          seen_by?: string | null
        }
        Relationships: []
      }
      notification_subscriptions: {
        Row: {
          auth: string
          created_at: string
          employee_id: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          employee_id: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          employee_id?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_subscriptions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_subscriptions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_templates: {
        Row: {
          body: string
          created_at: string
          enabled: boolean
          id: string
          template_key: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          enabled?: boolean
          id?: string
          template_key: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          enabled?: boolean
          id?: string
          template_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      partner_branch_shares: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          employee_id: string
          id: string
          notes: string | null
          share_percentage: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          employee_id: string
          id?: string
          notes?: string | null
          share_percentage: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          employee_id?: string
          id?: string
          notes?: string | null
          share_percentage?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_branch_shares_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_branch_shares_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_branch_shares_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      password_history: {
        Row: {
          created_at: string | null
          email: string
          id: string
          password_hash: string
          salt: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          password_hash: string
          salt: string
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          password_hash?: string
          salt?: string
        }
        Relationships: []
      }
      payment_amount_corrections: {
        Row: {
          created_at: string
          created_by: string
          evidence: string | null
          id: string
          invoice_id: string | null
          new_subtotal: number | null
          new_tax: number | null
          new_total: number | null
          old_subtotal: number | null
          old_tax: number | null
          old_total: number | null
          source: string
          submission_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          evidence?: string | null
          id?: string
          invoice_id?: string | null
          new_subtotal?: number | null
          new_tax?: number | null
          new_total?: number | null
          old_subtotal?: number | null
          old_tax?: number | null
          old_total?: number | null
          source: string
          submission_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          evidence?: string | null
          id?: string
          invoice_id?: string | null
          new_subtotal?: number | null
          new_tax?: number | null
          new_total?: number | null
          old_subtotal?: number | null
          old_tax?: number | null
          old_total?: number | null
          source?: string
          submission_id?: string | null
        }
        Relationships: []
      }
      payment_deletion_requests: {
        Row: {
          created_at: string
          id: string
          payment_id: string
          reason: string | null
          requested_by: string
          requested_by_email: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payment_id: string
          reason?: string | null
          requested_by: string
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          payment_id?: string
          reason?: string | null
          requested_by?: string
          requested_by_email?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_deletion_requests_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: []
      }
      payment_references: {
        Row: {
          amount: number | null
          branch_id: string | null
          claim_key: string | null
          claim_proof: string | null
          client_ref: string
          created_at: string
          invoice_id: string | null
          reference: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          branch_id?: string | null
          claim_key?: string | null
          claim_proof?: string | null
          client_ref: string
          created_at?: string
          invoice_id?: string | null
          reference: string
          used_at?: string | null
        }
        Update: {
          amount?: number | null
          branch_id?: string | null
          claim_key?: string | null
          claim_proof?: string | null
          client_ref?: string
          created_at?: string
          invoice_id?: string | null
          reference?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_references_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          client_ref: string | null
          created_at: string
          created_by: string | null
          extra_proofs: NonNullable<Json>
          id: string
          invoice_id: string
          is_verified: boolean
          notes: string | null
          payment_date: string
          payment_method: string
          payment_number: string
          processed_by: string | null
          proof_of_payment_url: string | null
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          reference_number: string | null
          transfer_reference: string | null
          updated_at: string
          updated_by: string | null
          verification_rejection_reason: string | null
          verification_status: string | null
          verified_at: string | null
          verified_by: string | null
          _auto_payment_tallies: boolean | null
          _payment_counted_amount: number | null
        }
        ComputedFields: "_auto_payment_tallies" | "_payment_counted_amount"
        Insert: {
          amount: number
          client_ref?: string | null
          created_at?: string
          created_by?: string | null
          extra_proofs?: NonNullable<Json>
          id?: string
          invoice_id: string
          is_verified?: boolean
          notes?: string | null
          payment_date?: string
          payment_method: string
          payment_number: string
          processed_by?: string | null
          proof_of_payment_url?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          reference_number?: string | null
          transfer_reference?: string | null
          updated_at?: string
          updated_by?: string | null
          verification_rejection_reason?: string | null
          verification_status?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          client_ref?: string | null
          created_at?: string
          created_by?: string | null
          extra_proofs?: NonNullable<Json>
          id?: string
          invoice_id?: string
          is_verified?: boolean
          notes?: string | null
          payment_date?: string
          payment_method?: string
          payment_number?: string
          processed_by?: string | null
          proof_of_payment_url?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          reference_number?: string | null
          transfer_reference?: string | null
          updated_at?: string
          updated_by?: string | null
          verification_rejection_reason?: string | null
          verification_status?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_cpf_year_reviews: {
        Row: {
          annual_subject_ow: number
          created_at: string
          employee_id: string
          prior_subject_aw: number
          reviewed_by: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          annual_subject_ow: number
          created_at?: string
          employee_id: string
          prior_subject_aw: number
          reviewed_by?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          annual_subject_ow?: number
          created_at?: string
          employee_id?: string
          prior_subject_aw?: number
          reviewed_by?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_cpf_year_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_cpf_year_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_monthly_overrides: {
        Row: {
          allowances: Json | null
          base_salary: number | null
          created_at: string | null
          deductions: Json | null
          employee_id: string
          encashment_override: number | null
          hourly_rate: number | null
          id: string
          leave_records_complete: boolean
          month: string
          recovery_reviewed: boolean
          unpaid_leave_days_override: number | null
          updated_at: string | null
          working_days: number[] | null
          year: number
        }
        ComputedFields: never
        Insert: {
          allowances?: Json | null
          base_salary?: number | null
          created_at?: string | null
          deductions?: Json | null
          employee_id: string
          encashment_override?: number | null
          hourly_rate?: number | null
          id?: string
          leave_records_complete?: boolean
          month: string
          recovery_reviewed?: boolean
          unpaid_leave_days_override?: number | null
          updated_at?: string | null
          working_days?: number[] | null
          year: number
        }
        Update: {
          allowances?: Json | null
          base_salary?: number | null
          created_at?: string | null
          deductions?: Json | null
          employee_id?: string
          encashment_override?: number | null
          hourly_rate?: number | null
          id?: string
          leave_records_complete?: boolean
          month?: string
          recovery_reviewed?: boolean
          unpaid_leave_days_override?: number | null
          updated_at?: string | null
          working_days?: number[] | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_monthly_overrides_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_monthly_overrides_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_payment_entries: {
        Row: {
          actor: string
          amount: number
          created_at: string
          employee_id: string
          id: string
          kind: string
          payment_date: string
          reason: string
          reference: string
          run_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          amount: number
          created_at?: string
          employee_id: string
          id?: string
          kind: string
          payment_date: string
          reason?: string
          reference: string
          run_id: string
          updated_at?: string
        }
        Update: {
          actor?: string
          amount?: number
          created_at?: string
          employee_id?: string
          id?: string
          kind?: string
          payment_date?: string
          reason?: string
          reference?: string
          run_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_payment_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_payment_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_payment_entries_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_records: {
        Row: {
          cpf_paid: boolean | null
          cpf_paid_at: string | null
          cpf_paid_by: string | null
          created_at: string | null
          employee_id: string | null
          finalized_at: string | null
          finalized_by: string | null
          id: string
          is_locked: boolean | null
          month: string
          payroll_data: NonNullable<Json>
          run_id: string | null
          salary_paid: boolean | null
          salary_paid_at: string | null
          salary_paid_by: string | null
          status: string | null
          updated_at: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          cpf_paid?: boolean | null
          cpf_paid_at?: string | null
          cpf_paid_by?: string | null
          created_at?: string | null
          employee_id?: string | null
          finalized_at?: string | null
          finalized_by?: string | null
          id: string
          is_locked?: boolean | null
          month: string
          payroll_data: NonNullable<Json>
          run_id?: string | null
          salary_paid?: boolean | null
          salary_paid_at?: string | null
          salary_paid_by?: string | null
          status?: string | null
          updated_at?: string | null
          year: number
        }
        Update: {
          cpf_paid?: boolean | null
          cpf_paid_at?: string | null
          cpf_paid_by?: string | null
          created_at?: string | null
          employee_id?: string | null
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          is_locked?: boolean | null
          month?: string
          payroll_data?: NonNullable<Json>
          run_id?: string | null
          salary_paid?: boolean | null
          salary_paid_at?: string | null
          salary_paid_by?: string | null
          status?: string | null
          updated_at?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_records_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_run_reviews: {
        Row: {
          employee_id: string
          fingerprint: string
          reviewed_at: string
          reviewed_by: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          employee_id: string
          fingerprint: string
          reviewed_at?: string
          reviewed_by: string
          run_id: string
        }
        Update: {
          employee_id?: string
          fingerprint?: string
          reviewed_at?: string
          reviewed_by?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_run_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_reviews_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          cpf_reference: string | null
          created_at: string
          cutoff: string
          editing_employee_ids: NonNullable<Json>
          id: string
          kind: string
          payment_date: string
          payment_reference: string | null
          period: string
          previous_cpf: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          cpf_reference?: string | null
          created_at?: string
          cutoff: string
          editing_employee_ids?: NonNullable<Json>
          id?: string
          kind?: string
          payment_date: string
          payment_reference?: string | null
          period: string
          previous_cpf?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          cpf_reference?: string | null
          created_at?: string
          cutoff?: string
          editing_employee_ids?: NonNullable<Json>
          id?: string
          kind?: string
          payment_date?: string
          payment_reference?: string | null
          period?: string
          previous_cpf?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      payroll_source_allocations: {
        Row: {
          amount: number
          created_at: string
          earning_month: string
          employee_id: string
          id: string
          run_id: string
          source_id: string
          source_type: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          earning_month: string
          employee_id: string
          id?: string
          run_id: string
          source_id: string
          source_type: string
          state?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          earning_month?: string
          employee_id?: string
          id?: string
          run_id?: string
          source_id?: string
          source_type?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_source_allocations_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      perth_event_registrations: {
        Row: {
          age_division: string | null
          client_ref: string | null
          club: string
          comp_events: string[]
          created_at: string
          date_of_birth: string
          email: string
          first_name: string
          gender: string
          grade: string
          id: string
          is_gaonhae_student: boolean
          is_unpaid: boolean
          last_name: string
          phone: string
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string | null
          seminars: string[]
          signature_data_url: string | null
          status: string
          student_id: string | null
          total_amount: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          age_division?: string | null
          client_ref?: string | null
          club: string
          comp_events?: string[]
          created_at?: string
          date_of_birth: string
          email: string
          first_name: string
          gender: string
          grade: string
          id?: string
          is_gaonhae_student?: boolean
          is_unpaid?: boolean
          last_name: string
          phone: string
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          seminars?: string[]
          signature_data_url?: string | null
          status?: string
          student_id?: string | null
          total_amount: number
          unit_price: number
        }
        Update: {
          age_division?: string | null
          client_ref?: string | null
          club?: string
          comp_events?: string[]
          created_at?: string
          date_of_birth?: string
          email?: string
          first_name?: string
          gender?: string
          grade?: string
          id?: string
          is_gaonhae_student?: boolean
          is_unpaid?: boolean
          last_name?: string
          phone?: string
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          seminars?: string[]
          signature_data_url?: string | null
          status?: string
          student_id?: string | null
          total_amount?: number
          unit_price?: number
        }
        Relationships: []
      }
      pl_categories: {
        Row: {
          created_at: string
          created_by: string | null
          default_cost_price: number | null
          id: string
          name: string
          sort_order: number | null
          type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          default_cost_price?: number | null
          id?: string
          name: string
          sort_order?: number | null
          type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_cost_price?: number | null
          id?: string
          name?: string
          sort_order?: number | null
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      price_rules: {
        Row: {
          belt_max: string | null
          belt_min: string | null
          branch_id: string | null
          created_at: string
          created_by: string | null
          discount_percentage: number | null
          effective_from: string | null
          effective_to: string | null
          id: string
          is_active: boolean | null
          price_override: number | null
          product_id: string
          rule_name: string
          tax_included: boolean | null
          tax_rate: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          belt_max?: string | null
          belt_min?: string | null
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_percentage?: number | null
          effective_from?: string | null
          effective_to?: string | null
          id?: string
          is_active?: boolean | null
          price_override?: number | null
          product_id: string
          rule_name: string
          tax_included?: boolean | null
          tax_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          belt_max?: string | null
          belt_min?: string | null
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_percentage?: number | null
          effective_from?: string | null
          effective_to?: string | null
          id?: string
          is_active?: boolean | null
          price_override?: number | null
          product_id?: string
          rule_name?: string
          tax_included?: boolean | null
          tax_rate?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          sort_order: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          sort_order?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          sort_order?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      product_term_prices: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          from_term: number
          from_year: number
          id: string
          price: number
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          from_term: number
          from_year: number
          id?: string
          price: number
          product_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          from_term?: number
          from_year?: number
          id?: string
          price?: number
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_term_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variant_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean | null
          name: string
          presets: Json | null
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          name: string
          presets?: Json | null
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          name?: string
          presets?: Json | null
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          allowed_belt_levels: string[] | null
          allowed_class_types: string[] | null
          available_sizes: string[] | null
          available_variants: Json | null
          base_price: number
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          is_adhoc_lesson: boolean | null
          is_lesson: boolean | null
          is_recurring: boolean | null
          is_service: boolean
          kind: string | null
          lesson_days: string[] | null
          lessons_per_week: number | null
          max_age: number | null
          max_belt_level: string | null
          metadata: Json | null
          min_age: number | null
          min_belt_level: string | null
          name: string
          requires_belt_level: boolean | null
          requires_belt_rank: boolean | null
          requires_color: boolean | null
          requires_size: boolean | null
          session_count: number | null
          sku: string
          tax_rate: number | null
          term_id: string | null
          updated_at: string
          updated_by: string | null
          validity_months: number | null
          validity_type: string | null
          warn_below_quantity: number | null
        }
        ComputedFields: never
        Insert: {
          allowed_belt_levels?: string[] | null
          allowed_class_types?: string[] | null
          available_sizes?: string[] | null
          available_variants?: Json | null
          base_price?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_adhoc_lesson?: boolean | null
          is_lesson?: boolean | null
          is_recurring?: boolean | null
          is_service?: boolean
          kind?: string | null
          lesson_days?: string[] | null
          lessons_per_week?: number | null
          max_age?: number | null
          max_belt_level?: string | null
          metadata?: Json | null
          min_age?: number | null
          min_belt_level?: string | null
          name: string
          requires_belt_level?: boolean | null
          requires_belt_rank?: boolean | null
          requires_color?: boolean | null
          requires_size?: boolean | null
          session_count?: number | null
          sku: string
          tax_rate?: number | null
          term_id?: string | null
          updated_at?: string
          updated_by?: string | null
          validity_months?: number | null
          validity_type?: string | null
          warn_below_quantity?: number | null
        }
        Update: {
          allowed_belt_levels?: string[] | null
          allowed_class_types?: string[] | null
          available_sizes?: string[] | null
          available_variants?: Json | null
          base_price?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_adhoc_lesson?: boolean | null
          is_lesson?: boolean | null
          is_recurring?: boolean | null
          is_service?: boolean
          kind?: string | null
          lesson_days?: string[] | null
          lessons_per_week?: number | null
          max_age?: number | null
          max_belt_level?: string | null
          metadata?: Json | null
          min_age?: number | null
          min_belt_level?: string | null
          name?: string
          requires_belt_level?: boolean | null
          requires_belt_rank?: boolean | null
          requires_color?: boolean | null
          requires_size?: boolean | null
          session_count?: number | null
          sku?: string
          tax_rate?: number | null
          term_id?: string | null
          updated_at?: string
          updated_by?: string | null
          validity_months?: number | null
          validity_type?: string | null
          warn_below_quantity?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_card_settings: {
        Row: {
          branch_id: string
          calendar_as_term: boolean
          enabled: boolean
          mute_unpaid_warnings: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          calendar_as_term?: boolean
          enabled?: boolean
          mute_unpaid_warnings?: boolean
          updated_at?: string
        }
        Update: {
          branch_id?: string
          calendar_as_term?: boolean
          enabled?: boolean
          mute_unpaid_warnings?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      public_chat_callback_requests: {
        Row: {
          branch_id: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_student_id: string | null
          current_belt: string | null
          date_of_birth: string | null
          email_sent_at: string | null
          first_name: string | null
          gender: string | null
          handled_booking_keys: string[]
          id: string
          last_name: string | null
          matched_student_id: string | null
          message: string | null
          name: string | null
          preferred_time: string | null
          rejected_at: string | null
          rejected_reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          resolved_note: string | null
          session_id: string | null
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_student_id?: string | null
          current_belt?: string | null
          date_of_birth?: string | null
          email_sent_at?: string | null
          first_name?: string | null
          gender?: string | null
          handled_booking_keys?: string[]
          id?: string
          last_name?: string | null
          matched_student_id?: string | null
          message?: string | null
          name?: string | null
          preferred_time?: string | null
          rejected_at?: string | null
          rejected_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_note?: string | null
          session_id?: string | null
          status?: string
          type?: string
        }
        Update: {
          branch_id?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_student_id?: string | null
          current_belt?: string | null
          date_of_birth?: string | null
          email_sent_at?: string | null
          first_name?: string | null
          gender?: string | null
          handled_booking_keys?: string[]
          id?: string
          last_name?: string | null
          matched_student_id?: string | null
          message?: string | null
          name?: string | null
          preferred_time?: string | null
          rejected_at?: string | null
          rejected_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_note?: string | null
          session_id?: string | null
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_chat_callback_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "public_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      public_chat_events: {
        Row: {
          created_at: string
          id: string
          payload: Json | null
          session_id: string
          step: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload?: Json | null
          session_id: string
          step: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: Json | null
          session_id?: string
          step?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_chat_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "public_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      public_chat_payment_submissions: {
        Row: {
          amount: number | null
          amount_net: number | null
          branch_id: string | null
          category: string | null
          client_ref: string | null
          created_at: string
          extra_proofs: NonNullable<Json>
          gst_amount: number | null
          id: string
          items: NonNullable<Json>
          matched_invoice_id: string | null
          matched_student_id: string | null
          notes: string | null
          payment_method: string | null
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string | null
          reference_number: string | null
          session_id: string | null
          status: string
          _resolve_chat_submission_invoice: string | null
        }
        ComputedFields: "_resolve_chat_submission_invoice"
        Insert: {
          amount?: number | null
          amount_net?: number | null
          branch_id?: string | null
          category?: string | null
          client_ref?: string | null
          created_at?: string
          extra_proofs?: NonNullable<Json>
          gst_amount?: number | null
          id?: string
          items?: NonNullable<Json>
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          payment_method?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          session_id?: string | null
          status?: string
        }
        Update: {
          amount?: number | null
          amount_net?: number | null
          branch_id?: string | null
          category?: string | null
          client_ref?: string | null
          created_at?: string
          extra_proofs?: NonNullable<Json>
          gst_amount?: number | null
          id?: string
          items?: NonNullable<Json>
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          payment_method?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string | null
          reference_number?: string | null
          session_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_chat_payment_submissions_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_chat_payment_submissions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "public_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      public_chat_sessions: {
        Row: {
          branch_id: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          first_name: string | null
          gender: string | null
          id: string
          last_name: string | null
          matched_student_id: string | null
          outcome: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          gender?: string | null
          id?: string
          last_name?: string | null
          matched_student_id?: string | null
          outcome?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          first_name?: string | null
          gender?: string | null
          id?: string
          last_name?: string | null
          matched_student_id?: string | null
          outcome?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_chat_sessions_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      public_holidays: {
        Row: {
          country: string
          created_at: string | null
          date: string
          id: string
          is_monday_holiday: boolean
          name: string
          updated_at: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string | null
          date: string
          id?: string
          is_monday_holiday?: boolean
          name: string
          updated_at?: string | null
          year: number
        }
        Update: {
          country?: string
          created_at?: string | null
          date?: string
          id?: string
          is_monday_holiday?: boolean
          name?: string
          updated_at?: string | null
          year?: number
        }
        Relationships: []
      }
      published_pl_reports: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          month: number
          notes: string | null
          published_at: string
          published_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          month: number
          notes?: string | null
          published_at?: string
          published_by?: string | null
          year: number
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          month?: number
          notes?: string | null
          published_at?: string
          published_by?: string | null
          year?: number
        }
        Relationships: []
      }
      security_audit_log: {
        Row: {
          action: string
          created_at: string | null
          details: Json | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_email: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email: string
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email?: string
        }
        Relationships: []
      }
      seminar_events: {
        Row: {
          belts: string[]
          branch_ids: string[]
          created_at: string
          display_order: number
          id: string
          indemnity_clause: string | null
          indemnity_template_name: string | null
          indemnity_template_url: string | null
          is_active: boolean
          min_packages: number
          multi_package_discount: boolean
          name: string
          packages: NonNullable<Json>
          require_grading_card: boolean
          require_passport: boolean
          require_photo: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          belts?: string[]
          branch_ids?: string[]
          created_at?: string
          display_order?: number
          id?: string
          indemnity_clause?: string | null
          indemnity_template_name?: string | null
          indemnity_template_url?: string | null
          is_active?: boolean
          min_packages?: number
          multi_package_discount?: boolean
          name: string
          packages?: NonNullable<Json>
          require_grading_card?: boolean
          require_passport?: boolean
          require_photo?: boolean
          updated_at?: string
        }
        Update: {
          belts?: string[]
          branch_ids?: string[]
          created_at?: string
          display_order?: number
          id?: string
          indemnity_clause?: string | null
          indemnity_template_name?: string | null
          indemnity_template_url?: string | null
          is_active?: boolean
          min_packages?: number
          multi_package_discount?: boolean
          name?: string
          packages?: NonNullable<Json>
          require_grading_card?: boolean
          require_passport?: boolean
          require_photo?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      seminar_payment_submissions: {
        Row: {
          amount: number
          amount_net: number | null
          branch_id: string
          client_ref: string | null
          collected: boolean
          collected_at: string | null
          collected_by: string | null
          created_at: string
          current_belt: string | null
          date_of_birth: string | null
          discount_amount: number
          email: string | null
          event_id: string | null
          first_name: string
          gender: string | null
          grading_card_urls: string[]
          gst_amount: number | null
          id: string
          indemnity_form_url: string | null
          last_name: string
          matched_invoice_id: string | null
          matched_student_id: string | null
          notes: string | null
          package_code: string
          package_label: string
          passport_url: string | null
          payment_method: string
          photo_url: string | null
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string
          reference_number: string
          reviewed_at: string | null
          reviewed_by: string | null
          session_dates: string[]
          signature_url: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_net?: number | null
          branch_id: string
          client_ref?: string | null
          collected?: boolean
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          discount_amount?: number
          email?: string | null
          event_id?: string | null
          first_name: string
          gender?: string | null
          grading_card_urls?: string[]
          gst_amount?: number | null
          id?: string
          indemnity_form_url?: string | null
          last_name: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          package_code: string
          package_label: string
          passport_url?: string | null
          payment_method: string
          photo_url?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url: string
          reference_number?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          session_dates?: string[]
          signature_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_net?: number | null
          branch_id?: string
          client_ref?: string | null
          collected?: boolean
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          discount_amount?: number
          email?: string | null
          event_id?: string | null
          first_name?: string
          gender?: string | null
          grading_card_urls?: string[]
          gst_amount?: number | null
          id?: string
          indemnity_form_url?: string | null
          last_name?: string
          matched_invoice_id?: string | null
          matched_student_id?: string | null
          notes?: string | null
          package_code?: string
          package_label?: string
          passport_url?: string | null
          payment_method?: string
          photo_url?: string | null
          proof_scan_amount?: number | null
          proof_scan_details?: Json | null
          proof_scan_status?: string | null
          proof_url?: string
          reference_number?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          session_dates?: string[]
          signature_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seminar_payment_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seminar_payment_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "seminar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seminar_payment_submissions_matched_invoice_id_fkey"
            columns: ["matched_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seminar_payment_submissions_matched_student_id_fkey"
            columns: ["matched_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      slot_booking_edit_requests: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          new_branch_id: string | null
          new_branch_name: string | null
          new_employee_id: string | null
          new_employee_name: string | null
          reason: string
          request_type: string
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          new_branch_id?: string | null
          new_branch_name?: string | null
          new_employee_id?: string | null
          new_employee_name?: string | null
          reason: string
          request_type: string
          requested_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          new_branch_id?: string | null
          new_branch_name?: string | null
          new_employee_id?: string | null
          new_employee_name?: string | null
          reason?: string
          request_type?: string
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: []
      }
      slot_booking_pricing_config: {
        Row: {
          created_at: string
          created_by: string | null
          dan_first_bonus: number
          dan_second_bonus: number
          dan_third_above_bonus: number
          effective_from: string | null
          friday_end_time: string | null
          friday_start_time: string | null
          id: string
          is_active: boolean | null
          milestone_10_slots_bonus: number | null
          milestone_16_slots_bonus: number | null
          milestone_5_slots_bonus: number | null
          monday_end_time: string | null
          monday_start_time: string | null
          saturday_end_time: string | null
          saturday_start_time: string | null
          sg_coach_level1_bonus: number
          sg_coach_level2_bonus: number
          stf_coach_induction_bonus: number
          stf_kyorugi_referee_bonus: number
          stf_poomsae_coach_level1_bonus: number
          stf_poomsae_coach_level2_bonus: number
          stf_poomsae_coach_level3_bonus: number
          stf_poomsae_referee_bonus: number
          sunday_end_time: string | null
          sunday_start_time: string | null
          thursday_end_time: string | null
          thursday_start_time: string | null
          tuesday_end_time: string | null
          tuesday_start_time: string | null
          updated_at: string
          updated_by: string | null
          wednesday_end_time: string | null
          wednesday_start_time: string | null
          weekday_base_rate: number
          weekend_base_rate: number
          years_of_service_bonus_per_year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dan_first_bonus?: number
          dan_second_bonus?: number
          dan_third_above_bonus?: number
          effective_from?: string | null
          friday_end_time?: string | null
          friday_start_time?: string | null
          id?: string
          is_active?: boolean | null
          milestone_10_slots_bonus?: number | null
          milestone_16_slots_bonus?: number | null
          milestone_5_slots_bonus?: number | null
          monday_end_time?: string | null
          monday_start_time?: string | null
          saturday_end_time?: string | null
          saturday_start_time?: string | null
          sg_coach_level1_bonus?: number
          sg_coach_level2_bonus?: number
          stf_coach_induction_bonus?: number
          stf_kyorugi_referee_bonus?: number
          stf_poomsae_coach_level1_bonus?: number
          stf_poomsae_coach_level2_bonus?: number
          stf_poomsae_coach_level3_bonus?: number
          stf_poomsae_referee_bonus?: number
          sunday_end_time?: string | null
          sunday_start_time?: string | null
          thursday_end_time?: string | null
          thursday_start_time?: string | null
          tuesday_end_time?: string | null
          tuesday_start_time?: string | null
          updated_at?: string
          updated_by?: string | null
          wednesday_end_time?: string | null
          wednesday_start_time?: string | null
          weekday_base_rate?: number
          weekend_base_rate?: number
          years_of_service_bonus_per_year?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dan_first_bonus?: number
          dan_second_bonus?: number
          dan_third_above_bonus?: number
          effective_from?: string | null
          friday_end_time?: string | null
          friday_start_time?: string | null
          id?: string
          is_active?: boolean | null
          milestone_10_slots_bonus?: number | null
          milestone_16_slots_bonus?: number | null
          milestone_5_slots_bonus?: number | null
          monday_end_time?: string | null
          monday_start_time?: string | null
          saturday_end_time?: string | null
          saturday_start_time?: string | null
          sg_coach_level1_bonus?: number
          sg_coach_level2_bonus?: number
          stf_coach_induction_bonus?: number
          stf_kyorugi_referee_bonus?: number
          stf_poomsae_coach_level1_bonus?: number
          stf_poomsae_coach_level2_bonus?: number
          stf_poomsae_coach_level3_bonus?: number
          stf_poomsae_referee_bonus?: number
          sunday_end_time?: string | null
          sunday_start_time?: string | null
          thursday_end_time?: string | null
          thursday_start_time?: string | null
          tuesday_end_time?: string | null
          tuesday_start_time?: string | null
          updated_at?: string
          updated_by?: string | null
          wednesday_end_time?: string | null
          wednesday_start_time?: string | null
          weekday_base_rate?: number
          weekend_base_rate?: number
          years_of_service_bonus_per_year?: number
        }
        Relationships: []
      }
      slot_bookings: {
        Row: {
          created_at: string | null
          date: string
          duration: number
          employee_id: string | null
          id: number
          purpose: string
          status: string
          time_slot: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date: string
          duration: number
          employee_id?: string | null
          id?: number
          purpose: string
          status?: string
          time_slot: string
        }
        Update: {
          created_at?: string | null
          date?: string
          duration?: number
          employee_id?: string | null
          id?: number
          purpose?: string
          status?: string
          time_slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "slot_bookings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slot_bookings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      slot_bookings_new: {
        Row: {
          approved_by: string | null
          approved_on: string | null
          booked_on: string
          branch_id: string
          branch_name: string
          created_at: string | null
          date: string
          employee_id: string
          employee_name: string
          id: string
          notes: string | null
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          approved_on?: string | null
          booked_on?: string
          branch_id: string
          branch_name: string
          created_at?: string | null
          date: string
          employee_id: string
          employee_name: string
          id: string
          notes?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          approved_by?: string | null
          approved_on?: string | null
          booked_on?: string
          branch_id?: string
          branch_name?: string
          created_at?: string | null
          date?: string
          employee_id?: string
          employee_name?: string
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "slot_bookings_new_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slot_bookings_new_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slot_bookings_new_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_ai_generations: {
        Row: {
          branch_name: string | null
          created_at: string
          created_by: string | null
          id: string
          mode: string | null
          model: string | null
          post_id: string | null
          prompt: Json | null
          response: Json | null
          tokens_used: number | null
        }
        ComputedFields: never
        Insert: {
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string | null
          model?: string | null
          post_id?: string | null
          prompt?: Json | null
          response?: Json | null
          tokens_used?: number | null
        }
        Update: {
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string | null
          model?: string | null
          post_id?: string | null
          prompt?: Json | null
          response?: Json | null
          tokens_used?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_ai_generations_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "sm_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_brand_settings: {
        Row: {
          banned_words: string[] | null
          branch_name: string
          brand_keywords: string[] | null
          color_palette: Json | null
          created_at: string
          cta_style: string | null
          default_hashtags: string[] | null
          emoji_style: string | null
          id: string
          logo_url: string | null
          posting_frequency: string | null
          preferred_caption_length: string | null
          target_audience: string | null
          tone_of_voice: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banned_words?: string[] | null
          branch_name: string
          brand_keywords?: string[] | null
          color_palette?: Json | null
          created_at?: string
          cta_style?: string | null
          default_hashtags?: string[] | null
          emoji_style?: string | null
          id?: string
          logo_url?: string | null
          posting_frequency?: string | null
          preferred_caption_length?: string | null
          target_audience?: string | null
          tone_of_voice?: string | null
          updated_at?: string
        }
        Update: {
          banned_words?: string[] | null
          branch_name?: string
          brand_keywords?: string[] | null
          color_palette?: Json | null
          created_at?: string
          cta_style?: string | null
          default_hashtags?: string[] | null
          emoji_style?: string | null
          id?: string
          logo_url?: string | null
          posting_frequency?: string | null
          preferred_caption_length?: string | null
          target_audience?: string | null
          tone_of_voice?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sm_caricatures: {
        Row: {
          branch_name: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          image_url: string
          is_active: boolean
          name: string
          storage_path: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url: string
          is_active?: boolean
          name: string
          storage_path: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string
          is_active?: boolean
          name?: string
          storage_path?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      sm_media_assets: {
        Row: {
          branch_name: string
          content_kind: string
          created_at: string
          duration_seconds: number | null
          height: number | null
          id: string
          mime_type: string
          storage_path: string
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          branch_name: string
          content_kind: string
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          mime_type: string
          storage_path: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          branch_name?: string
          content_kind?: string
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: []
      }
      sm_post_assets: {
        Row: {
          asset_id: string
          position: number
          post_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          position?: number
          post_id: string
        }
        Update: {
          asset_id?: string
          position?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sm_post_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "sm_media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sm_post_assets_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "sm_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_post_metrics: {
        Row: {
          comments: number | null
          created_at: string
          id: string
          likes: number | null
          notes: string | null
          platform: string
          post_id: string
          recorded_at: string
          recorded_by: string | null
          saves: number | null
          shares: number | null
          updated_at: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          comments?: number | null
          created_at?: string
          id?: string
          likes?: number | null
          notes?: string | null
          platform: string
          post_id: string
          recorded_at?: string
          recorded_by?: string | null
          saves?: number | null
          shares?: number | null
          updated_at?: string
          views?: number | null
        }
        Update: {
          comments?: number | null
          created_at?: string
          id?: string
          likes?: number | null
          notes?: string | null
          platform?: string
          post_id?: string
          recorded_at?: string
          recorded_by?: string | null
          saves?: number | null
          shares?: number | null
          updated_at?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sm_post_metrics_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "sm_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      sm_posts: {
        Row: {
          approved_by: string | null
          branch_name: string
          caption: string | null
          content_type: string
          created_at: string
          created_by: string | null
          cta: string | null
          event_name: string | null
          failure_reason: string | null
          hashtags: string[] | null
          id: string
          ig_account_id: string | null
          ig_media_id: string | null
          instructor_name: string | null
          notes_for_ai: string | null
          overlay_text: string | null
          platform_captions: NonNullable<Json>
          posted_platforms: NonNullable<Json>
          published_at: string | null
          reel_title: string | null
          scheduled_for: string | null
          status: string
          student_name: string | null
          tags: string[] | null
          target_platforms: string[]
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          branch_name: string
          caption?: string | null
          content_type: string
          created_at?: string
          created_by?: string | null
          cta?: string | null
          event_name?: string | null
          failure_reason?: string | null
          hashtags?: string[] | null
          id?: string
          ig_account_id?: string | null
          ig_media_id?: string | null
          instructor_name?: string | null
          notes_for_ai?: string | null
          overlay_text?: string | null
          platform_captions?: NonNullable<Json>
          posted_platforms?: NonNullable<Json>
          published_at?: string | null
          reel_title?: string | null
          scheduled_for?: string | null
          status?: string
          student_name?: string | null
          tags?: string[] | null
          target_platforms?: string[]
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          branch_name?: string
          caption?: string | null
          content_type?: string
          created_at?: string
          created_by?: string | null
          cta?: string | null
          event_name?: string | null
          failure_reason?: string | null
          hashtags?: string[] | null
          id?: string
          ig_account_id?: string | null
          ig_media_id?: string | null
          instructor_name?: string | null
          notes_for_ai?: string | null
          overlay_text?: string | null
          platform_captions?: NonNullable<Json>
          posted_platforms?: NonNullable<Json>
          published_at?: string | null
          reel_title?: string | null
          scheduled_for?: string | null
          status?: string
          student_name?: string | null
          tags?: string[] | null
          target_platforms?: string[]
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sm_prompt_presets: {
        Row: {
          branch_name: string
          created_at: string
          id: string
          name: string
          prompt: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_name: string
          created_at?: string
          id?: string
          name: string
          prompt: string
          updated_at?: string
        }
        Update: {
          branch_name?: string
          created_at?: string
          id?: string
          name?: string
          prompt?: string
          updated_at?: string
        }
        Relationships: []
      }
      sm_publish_logs: {
        Row: {
          attempted_at: string
          error_message: string | null
          id: string
          ig_response: Json | null
          post_id: string | null
          success: boolean
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          error_message?: string | null
          id?: string
          ig_response?: Json | null
          post_id?: string | null
          success: boolean
        }
        Update: {
          attempted_at?: string
          error_message?: string | null
          id?: string
          ig_response?: Json | null
          post_id?: string | null
          success?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "sm_publish_logs_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "sm_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_campaigns: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          failed_count: number
          filters_json: NonNullable<Json>
          id: string
          name: string
          scheduled_at: string
          sent_count: number
          status: string
          total_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          failed_count?: number
          filters_json?: NonNullable<Json>
          id?: string
          name: string
          scheduled_at?: string
          sent_count?: number
          status?: string
          total_count?: number
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          failed_count?: number
          filters_json?: NonNullable<Json>
          id?: string
          name?: string
          scheduled_at?: string
          sent_count?: number
          status?: string
          total_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      sms_device_branches: {
        Row: {
          branch_id: string
          created_at: string
          device_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          device_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          device_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_device_branches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_device_branches_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "sms_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_devices: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          label: string
          last_seen_at: string | null
          poll_interval_seconds: number
          send_delay_ms: number
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          last_seen_at?: string | null
          poll_interval_seconds?: number
          send_delay_ms?: number
          token_hash: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          last_seen_at?: string | null
          poll_interval_seconds?: number
          send_delay_ms?: number
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      sms_messages: {
        Row: {
          body: string
          created_at: string
          direction: string
          id: string
          outbound_id: string | null
          phone: string
          sent_at: string
          status: string | null
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          direction: string
          id?: string
          outbound_id?: string | null
          phone: string
          sent_at?: string
          status?: string | null
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          direction?: string
          id?: string
          outbound_id?: string | null
          phone?: string
          sent_at?: string
          status?: string | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_messages_outbound_id_fkey"
            columns: ["outbound_id"]
            isOneToOne: false
            referencedRelation: "sms_outbound"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "sms_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_outbound: {
        Row: {
          body: string
          branch_id: string | null
          campaign_id: string | null
          created_at: string
          device_id: string | null
          device_message_id: string | null
          error: string | null
          id: string
          phone: string
          send_at: string
          sent_at: string | null
          status: string
          student_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          branch_id?: string | null
          campaign_id?: string | null
          created_at?: string
          device_id?: string | null
          device_message_id?: string | null
          error?: string | null
          id?: string
          phone: string
          send_at?: string
          sent_at?: string | null
          status?: string
          student_id?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          branch_id?: string | null
          campaign_id?: string | null
          created_at?: string
          device_id?: string | null
          device_message_id?: string | null
          error?: string | null
          id?: string
          phone?: string
          send_at?: string
          sent_at?: string | null
          status?: string
          student_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_outbound_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_outbound_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "sms_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_outbound_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "sms_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_outbound_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_threads: {
        Row: {
          created_at: string
          id: string
          last_direction: string | null
          last_message_at: string
          last_snippet: string | null
          phone: string
          student_id: string | null
          unread_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_direction?: string | null
          last_message_at?: string
          last_snippet?: string | null
          phone: string
          student_id?: string | null
          unread_count?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_direction?: string | null
          last_message_at?: string
          last_snippet?: string | null
          phone?: string
          student_id?: string | null
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_threads_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          branch_id: string
          caption: string | null
          content_type: string
          created_at: string
          created_by: string | null
          cta: string | null
          failure_reason: string | null
          hashtags: string[] | null
          id: string
          instagram_media_id: string | null
          instagram_permalink: string | null
          media_type: string | null
          media_url: string | null
          published_at: string | null
          rejection_note: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id: string
          caption?: string | null
          content_type: string
          created_at?: string
          created_by?: string | null
          cta?: string | null
          failure_reason?: string | null
          hashtags?: string[] | null
          id?: string
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          media_type?: string | null
          media_url?: string | null
          published_at?: string | null
          rejection_note?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string
          caption?: string | null
          content_type?: string
          created_at?: string
          created_by?: string | null
          cta?: string | null
          failure_reason?: string | null
          hashtags?: string[] | null
          id?: string
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          media_type?: string | null
          media_url?: string | null
          published_at?: string | null
          rejection_note?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      status_normalisation_log: {
        Row: {
          created_at: string
          created_by: string
          id: string
          new_status: string | null
          old_status: string | null
          reason: string | null
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          new_status?: string | null
          old_status?: string | null
          reason?: string | null
          record_id: string
          table_name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          new_status?: string | null
          old_status?: string | null
          reason?: string | null
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      student_auth: {
        Row: {
          auth_user_id: string | null
          created_at: string | null
          email: string
          id: string
          student_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string | null
          email: string
          id?: string
          student_id: string
          updated_at?: string | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string | null
          email?: string
          id?: string
          student_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_auth_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_branch_chats: {
        Row: {
          branch_id: string
          created_at: string | null
          id: string
          is_read: boolean | null
          message: string
          sender_id: string
          sender_name: string
          sender_type: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message: string
          sender_id: string
          sender_name: string
          sender_type: string
          student_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message?: string
          sender_id?: string
          sender_name?: string
          sender_type?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_branch_chats_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_branch_chats_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_branches: {
        Row: {
          added_by: string | null
          branch_id: string
          created_at: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          branch_id: string
          created_at?: string
          student_id: string
        }
        Update: {
          added_by?: string | null
          branch_id?: string
          created_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_branches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_branches_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_certificates: {
        Row: {
          created_at: string
          id: string
          image_path: string | null
          invoice_id: string | null
          issue_date: string | null
          rank: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          scan: Json | null
          series: string
          source: string
          status: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_path?: string | null
          invoice_id?: string | null
          issue_date?: string | null
          rank?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scan?: Json | null
          series?: string
          source?: string
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_path?: string | null
          invoice_id?: string | null
          issue_date?: string | null
          rank?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scan?: Json | null
          series?: string
          source?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_change_logs: {
        Row: {
          action: string
          changed_by: string | null
          changed_by_email: string | null
          changes: Json | null
          created_at: string
          field_name: string | null
          id: string
          ip_address: string | null
          new_value: string | null
          old_value: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by?: string | null
          changed_by_email?: string | null
          changes?: Json | null
          created_at?: string
          field_name?: string | null
          id?: string
          ip_address?: string | null
          new_value?: string | null
          old_value?: string | null
          student_id: string
        }
        Update: {
          action?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changes?: Json | null
          created_at?: string
          field_name?: string | null
          id?: string
          ip_address?: string | null
          new_value?: string | null
          old_value?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_change_logs_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_credits: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          description: string
          id: string
          reference_id: string | null
          student_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          reference_id?: string | null
          student_id: string
          type: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          reference_id?: string | null
          student_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_credits_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_emergency_contacts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_primary: boolean | null
          name: string
          phone: string
          relationship: string
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean | null
          name: string
          phone: string
          relationship: string
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean | null
          name?: string
          phone?: string
          relationship?: string
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_emergency_contacts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_grading_history: {
        Row: {
          belt_from: string | null
          belt_to: string
          branch_id: string | null
          certificate_issued: boolean | null
          created_at: string
          created_by: string | null
          examiner_name: string | null
          grading_date: string
          grading_registration_id: string | null
          id: string
          notes: string | null
          result: string | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          belt_from?: string | null
          belt_to: string
          branch_id?: string | null
          certificate_issued?: boolean | null
          created_at?: string
          created_by?: string | null
          examiner_name?: string | null
          grading_date: string
          grading_registration_id?: string | null
          id?: string
          notes?: string | null
          result?: string | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          belt_from?: string | null
          belt_to?: string
          branch_id?: string | null
          certificate_issued?: boolean | null
          created_at?: string
          created_by?: string | null
          examiner_name?: string | null
          grading_date?: string
          grading_registration_id?: string | null
          id?: string
          notes?: string | null
          result?: string | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_grading_history_grading_registration_id_fkey"
            columns: ["grading_registration_id"]
            isOneToOne: false
            referencedRelation: "grading_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_grading_history_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_medical_notes: {
        Row: {
          allergies: string | null
          created_at: string
          created_by: string | null
          dietary_restrictions: string | null
          id: string
          last_updated_at: string | null
          medical_condition: string | null
          medications: string | null
          other_notes: string | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          created_at?: string
          created_by?: string | null
          dietary_restrictions?: string | null
          id?: string
          last_updated_at?: string | null
          medical_condition?: string | null
          medications?: string | null
          other_notes?: string | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allergies?: string | null
          created_at?: string
          created_by?: string | null
          dietary_restrictions?: string | null
          id?: string
          last_updated_at?: string | null
          medical_condition?: string | null
          medications?: string | null
          other_notes?: string | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_medical_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_memberships: {
        Row: {
          branch_id: string | null
          created_at: string
          id: string
          invoice_id: string | null
          invoice_item_id: string | null
          membership_year: number
          private_lessons_total: number
          private_lessons_used: number
          student_id: string
          tier: string
          updated_at: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          invoice_item_id?: string | null
          membership_year: number
          private_lessons_total?: number
          private_lessons_used?: number
          student_id: string
          tier: string
          updated_at?: string
          valid_to?: string | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          invoice_item_id?: string | null
          membership_year?: number
          private_lessons_total?: number
          private_lessons_used?: number
          student_id?: string
          tier?: string
          updated_at?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_memberships_invoice_item_id_fkey"
            columns: ["invoice_item_id"]
            isOneToOne: false
            referencedRelation: "invoice_items"
            referencedColumns: ["id"]
          },
        ]
      }
      student_merge_requests: {
        Row: {
          created_at: string
          drop_ids: string[]
          id: string
          keep_id: string
          merge_result: Json | null
          rejection_reason: string | null
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drop_ids: string[]
          id?: string
          keep_id: string
          merge_result?: Json | null
          rejection_reason?: string | null
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          drop_ids?: string[]
          id?: string
          keep_id?: string
          merge_result?: Json | null
          rejection_reason?: string | null
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      student_notification_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          id: string
          p256dh: string
          student_id: string
          updated_at: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          id?: string
          p256dh: string
          student_id: string
          updated_at?: string | null
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          student_id?: string
          updated_at?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_notification_subscriptions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_progress_cards: {
        Row: {
          age_snapshot: number | null
          belt_snapshot: string | null
          branch_id: string | null
          comments: string | null
          created_at: string
          grading_readiness: string | null
          id: string
          ratings: NonNullable<Json>
          report_date: string
          student_id: string
          term_calendar_id: string
          term_label: string | null
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          age_snapshot?: number | null
          belt_snapshot?: string | null
          branch_id?: string | null
          comments?: string | null
          created_at?: string
          grading_readiness?: string | null
          id?: string
          ratings?: NonNullable<Json>
          report_date?: string
          student_id: string
          term_calendar_id: string
          term_label?: string | null
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          age_snapshot?: number | null
          belt_snapshot?: string | null
          branch_id?: string | null
          comments?: string | null
          created_at?: string
          grading_readiness?: string | null
          id?: string
          ratings?: NonNullable<Json>
          report_date?: string
          student_id?: string
          term_calendar_id?: string
          term_label?: string | null
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_progress_cards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_progress_cards_term_calendar_id_fkey"
            columns: ["term_calendar_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      student_registrations: {
        Row: {
          address: string | null
          branch_id: string | null
          certificate_name: string | null
          created_at: string
          current_belt: string | null
          date_of_birth: string | null
          dietary_restrictions: string | null
          display_name: string | null
          email: string | null
          emergency_contact_2_name: string | null
          emergency_contact_2_phone: string | null
          emergency_contact_2_relationship: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relationship: string | null
          first_name: string
          gender: string | null
          id: string
          languages_spoken: Json | null
          last_name: string
          medical_conditions: string | null
          nationality: Json | null
          notes: string | null
          nric_passport: string | null
          passport_no: string | null
          phone: string | null
          postal_code: string | null
          preferred_name: string | null
          previous_experience: string | null
          referral_source: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          signature_url: string | null
          status: string
          training_goals: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          branch_id?: string | null
          certificate_name?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          dietary_restrictions?: string | null
          display_name?: string | null
          email?: string | null
          emergency_contact_2_name?: string | null
          emergency_contact_2_phone?: string | null
          emergency_contact_2_relationship?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          first_name: string
          gender?: string | null
          id?: string
          languages_spoken?: Json | null
          last_name: string
          medical_conditions?: string | null
          nationality?: Json | null
          notes?: string | null
          nric_passport?: string | null
          passport_no?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          previous_experience?: string | null
          referral_source?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_url?: string | null
          status?: string
          training_goals?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          branch_id?: string | null
          certificate_name?: string | null
          created_at?: string
          current_belt?: string | null
          date_of_birth?: string | null
          dietary_restrictions?: string | null
          display_name?: string | null
          email?: string | null
          emergency_contact_2_name?: string | null
          emergency_contact_2_phone?: string | null
          emergency_contact_2_relationship?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          languages_spoken?: Json | null
          last_name?: string
          medical_conditions?: string | null
          nationality?: Json | null
          notes?: string | null
          nric_passport?: string | null
          passport_no?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          previous_experience?: string | null
          referral_source?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signature_url?: string | null
          status?: string
          training_goals?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_registrations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      student_update_requests: {
        Row: {
          created_at: string | null
          id: string
          requested_at: string | null
          requested_changes: NonNullable<Json>
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          requested_at?: string | null
          requested_changes: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          requested_at?: string | null
          requested_changes?: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_update_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "active_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_update_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_update_requests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_withdrawal_requests: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          requested_at: string
          requested_by: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string
          student_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          requested_at?: string
          requested_by: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id: string
          student_name: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          requested_at?: string
          requested_by?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string
          student_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_withdrawal_requests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          address: string | null
          allowed_class_types: string[] | null
          alt_emails: string[]
          alt_phones: string[]
          branch_id: string | null
          certificate_name: string | null
          created_at: string
          created_by: string | null
          current_belt: string | null
          date_of_birth: string | null
          dietary_restrictions: string | null
          display_name: string | null
          email: string | null
          emergency_contact_2_name: string | null
          emergency_contact_2_phone: string | null
          emergency_contact_2_relationship: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relationship: string | null
          enrollment_date: string | null
          first_name: string
          gender: string | null
          id: string
          is_employee: boolean
          languages_spoken: string[] | null
          last_dan_conversion_at: string | null
          last_name: string | null
          medical_conditions: string | null
          nationality: string[] | null
          notes: string | null
          nric_passport: string | null
          passport_no: string | null
          passport_photo_url: string | null
          phone: string | null
          poom_dan_certificate_url: string | null
          poom_dan_stage: number | null
          poom_dan_stage_set_at: string | null
          postal_code: string | null
          pre_conversion_poom: string | null
          preferred_name: string | null
          previous_experience: string | null
          referral_source: string | null
          registered_date: string | null
          status: string | null
          student_number: string
          training_goals: string | null
          trial_date: string | null
          trial_time: string | null
          updated_at: string
          updated_by: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          allowed_class_types?: string[] | null
          alt_emails?: string[]
          alt_phones?: string[]
          branch_id?: string | null
          certificate_name?: string | null
          created_at?: string
          created_by?: string | null
          current_belt?: string | null
          date_of_birth?: string | null
          dietary_restrictions?: string | null
          display_name?: string | null
          email?: string | null
          emergency_contact_2_name?: string | null
          emergency_contact_2_phone?: string | null
          emergency_contact_2_relationship?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          enrollment_date?: string | null
          first_name: string
          gender?: string | null
          id?: string
          is_employee?: boolean
          languages_spoken?: string[] | null
          last_dan_conversion_at?: string | null
          last_name?: string | null
          medical_conditions?: string | null
          nationality?: string[] | null
          notes?: string | null
          nric_passport?: string | null
          passport_no?: string | null
          passport_photo_url?: string | null
          phone?: string | null
          poom_dan_certificate_url?: string | null
          poom_dan_stage?: number | null
          poom_dan_stage_set_at?: string | null
          postal_code?: string | null
          pre_conversion_poom?: string | null
          preferred_name?: string | null
          previous_experience?: string | null
          referral_source?: string | null
          registered_date?: string | null
          status?: string | null
          student_number: string
          training_goals?: string | null
          trial_date?: string | null
          trial_time?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          allowed_class_types?: string[] | null
          alt_emails?: string[]
          alt_phones?: string[]
          branch_id?: string | null
          certificate_name?: string | null
          created_at?: string
          created_by?: string | null
          current_belt?: string | null
          date_of_birth?: string | null
          dietary_restrictions?: string | null
          display_name?: string | null
          email?: string | null
          emergency_contact_2_name?: string | null
          emergency_contact_2_phone?: string | null
          emergency_contact_2_relationship?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          enrollment_date?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          is_employee?: boolean
          languages_spoken?: string[] | null
          last_dan_conversion_at?: string | null
          last_name?: string | null
          medical_conditions?: string | null
          nationality?: string[] | null
          notes?: string | null
          nric_passport?: string | null
          passport_no?: string | null
          passport_photo_url?: string | null
          phone?: string | null
          poom_dan_certificate_url?: string | null
          poom_dan_stage?: number | null
          poom_dan_stage_set_at?: string | null
          postal_code?: string | null
          pre_conversion_poom?: string | null
          preferred_name?: string | null
          previous_experience?: string | null
          referral_source?: string | null
          registered_date?: string | null
          status?: string | null
          student_number?: string
          training_goals?: string | null
          trial_date?: string | null
          trial_time?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      studio_rental_settings: {
        Row: {
          branch_id: string
          created_at: string
          deposit_amount: number
          discounted_rate: number
          enabled: boolean
          hourly_rate: number
          monthly_threshold_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          deposit_amount?: number
          discounted_rate?: number
          enabled?: boolean
          hourly_rate?: number
          monthly_threshold_hours?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          deposit_amount?: number
          discounted_rate?: number
          enabled?: boolean
          hourly_rate?: number
          monthly_threshold_hours?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_rental_settings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_rental_submissions: {
        Row: {
          agreement_text: string
          branch_id: string
          client_ref: string | null
          contact_number: string
          created_at: string
          deposit_amount: number
          email: string
          gst_amount: number
          id: string
          id_document_url: string | null
          invoice_id: string | null
          is_commercial: boolean
          liability_cert_url: string | null
          nric_uen: string
          payment_id: string | null
          payment_method: string
          pricing: Json | null
          proof_url: string | null
          reference_number: string
          rental_amount: number
          renter_name: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sessions: NonNullable<Json>
          signature_data: string
          signed_at: string
          status: string
          total_amount: number
          total_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_text: string
          branch_id: string
          client_ref?: string | null
          contact_number: string
          created_at?: string
          deposit_amount?: number
          email: string
          gst_amount?: number
          id?: string
          id_document_url?: string | null
          invoice_id?: string | null
          is_commercial?: boolean
          liability_cert_url?: string | null
          nric_uen: string
          payment_id?: string | null
          payment_method?: string
          pricing?: Json | null
          proof_url?: string | null
          reference_number?: string
          rental_amount: number
          renter_name: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sessions: NonNullable<Json>
          signature_data: string
          signed_at?: string
          status?: string
          total_amount: number
          total_hours: number
          updated_at?: string
        }
        Update: {
          agreement_text?: string
          branch_id?: string
          client_ref?: string | null
          contact_number?: string
          created_at?: string
          deposit_amount?: number
          email?: string
          gst_amount?: number
          id?: string
          id_document_url?: string | null
          invoice_id?: string | null
          is_commercial?: boolean
          liability_cert_url?: string | null
          nric_uen?: string
          payment_id?: string | null
          payment_method?: string
          pricing?: Json | null
          proof_url?: string | null
          reference_number?: string
          rental_amount?: number
          renter_name?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sessions?: NonNullable<Json>
          signature_data?: string
          signed_at?: string
          status?: string
          total_amount?: number
          total_hours?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_rental_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "studio_rental_submissions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_deletion_requests: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          invoice_id: string | null
          reason: string | null
          record_id: string
          reference_number: string | null
          requested_by: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          student_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          reason?: string | null
          record_id: string
          reference_number?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status?: string
          student_name?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          reason?: string | null
          record_id?: string
          reference_number?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          student_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      submission_edit_requests: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          proposed_changes: NonNullable<Json>
          reason: string | null
          record_id: string
          reference_number: string | null
          requested_by: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          student_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          proposed_changes?: NonNullable<Json>
          reason?: string | null
          record_id: string
          reference_number?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status?: string
          student_name?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          proposed_changes?: NonNullable<Json>
          reason?: string | null
          record_id?: string
          reference_number?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          student_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      submission_match_events: {
        Row: {
          actor: string | null
          confidence: number | null
          created_at: string
          id: string
          method: string
          note: string | null
          previous_student_id: string | null
          scope: string
          student_id: string | null
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          method?: string
          note?: string | null
          previous_student_id?: string | null
          scope: string
          student_id?: string | null
          submission_id: string
        }
        Update: {
          actor?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          method?: string
          note?: string | null
          previous_student_id?: string | null
          scope?: string
          student_id?: string | null
          submission_id?: string
        }
        Relationships: []
      }
      submission_match_overrides: {
        Row: {
          actor: string | null
          blocked_student_id: string | null
          created_at: string
          id: string
          identity_key: string
          preferred_student_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          blocked_student_id?: string | null
          created_at?: string
          id?: string
          identity_key: string
          preferred_student_id?: string | null
          updated_at?: string
        }
        Update: {
          actor?: string | null
          blocked_student_id?: string | null
          created_at?: string
          id?: string
          identity_key?: string
          preferred_student_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      superadmin_alert_state: {
        Row: {
          id: number
          last_sent_at: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          last_sent_at?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          id?: number
          last_sent_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      superadmin_users: {
        Row: {
          created_at: string | null
          created_by: string
          employee_email: string
          employee_name: string
          id: string
          is_active: boolean | null
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by: string
          employee_email: string
          employee_name: string
          id?: string
          is_active?: boolean | null
          notes?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          employee_email?: string
          employee_name?: string
          id?: string
          is_active?: boolean | null
          notes?: string | null
        }
        Relationships: []
      }
      system_allowances: {
        Row: {
          created_at: string | null
          default_amount: number | null
          description: string | null
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          default_amount?: number | null
          description?: string | null
          id?: number
          name: string
        }
        Update: {
          created_at?: string | null
          default_amount?: number | null
          description?: string | null
          id?: number
          name?: string
        }
        Relationships: []
      }
      system_deductions: {
        Row: {
          created_at: string | null
          default_amount: number | null
          description: string | null
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          default_amount?: number | null
          description?: string | null
          id?: number
          name: string
        }
        Update: {
          created_at?: string | null
          default_amount?: number | null
          description?: string | null
          id?: number
          name?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      term_breaks: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          end_date: string
          id: string
          name: string
          start_date: string
          term_id: string
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_date: string
          id?: string
          name: string
          start_date: string
          term_id: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_date?: string
          id?: string
          name?: string
          start_date?: string
          term_id?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "term_breaks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "term_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      term_calendars: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string
          grace_days: number | null
          id: string
          is_active: boolean | null
          name: string
          start_date: string
          term_number: number | null
          total_weeks: number | null
          updated_at: string
          updated_by: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date: string
          grace_days?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          start_date: string
          term_number?: number | null
          total_weeks?: number | null
          updated_at?: string
          updated_by?: string | null
          year?: number | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string
          grace_days?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          start_date?: string
          term_number?: number | null
          total_weeks?: number | null
          updated_at?: string
          updated_by?: string | null
          year?: number | null
        }
        Relationships: []
      }
      trial_requests: {
        Row: {
          branch_id: string
          contact_email: string
          contact_name: string
          contact_phone: string
          created_at: string
          id: string
          participant_dob: string | null
          participant_name: string
          remarks: string | null
          source: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          contact_email: string
          contact_name: string
          contact_phone: string
          created_at?: string
          id?: string
          participant_dob?: string | null
          participant_name: string
          remarks?: string | null
          source?: string | null
          status?: string
        }
        Update: {
          branch_id?: string
          contact_email?: string
          contact_name?: string
          contact_phone?: string
          created_at?: string
          id?: string
          participant_dob?: string | null
          participant_name?: string
          remarks?: string | null
          source?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_requests_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      user_passwords: {
        Row: {
          created_at: string
          email: string
          failed_attempts: number | null
          id: string
          last_password_change: string | null
          locked_until: string | null
          must_change_password: boolean | null
          password_complexity_met: boolean | null
          password_hash: string
          requires_change: boolean | null
          salt: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          failed_attempts?: number | null
          id?: string
          last_password_change?: string | null
          locked_until?: string | null
          must_change_password?: boolean | null
          password_complexity_met?: boolean | null
          password_hash: string
          requires_change?: boolean | null
          salt?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          failed_attempts?: number | null
          id?: string
          last_password_change?: string | null
          locked_until?: string | null
          must_change_password?: boolean | null
          password_complexity_met?: boolean | null
          password_hash?: string
          requires_change?: boolean | null
          salt?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          created_at: string
          device_id: string | null
          email: string
          expires_at: string
          id: string
          last_activity: string | null
          logout_reason: string | null
          session_data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          email: string
          expires_at: string
          id?: string
          last_activity?: string | null
          logout_reason?: string | null
          session_data: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          email?: string
          expires_at?: string
          id?: string
          last_activity?: string | null
          logout_reason?: string | null
          session_data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      weekly_slot_config: {
        Row: {
          branch_id: string
          created_at: string | null
          friday: number
          id: string
          monday: number
          saturday: number
          sunday: number
          thursday: number
          tuesday: number
          updated_at: string | null
          wednesday: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string | null
          friday?: number
          id?: string
          monday?: number
          saturday?: number
          sunday?: number
          thursday?: number
          tuesday?: number
          updated_at?: string | null
          wednesday?: number
        }
        Update: {
          branch_id?: string
          created_at?: string | null
          friday?: number
          id?: string
          monday?: number
          saturday?: number
          sunday?: number
          thursday?: number
          tuesday?: number
          updated_at?: string | null
          wednesday?: number
        }
        Relationships: [
          {
            foreignKeyName: "weekly_slot_config_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_employees: {
        Row: {
          address: string | null
          bank_account: string | null
          bank_name: string | null
          base_salary: number | null
          created_at: string | null
          date_of_birth: string | null
          department: string | null
          display_name: string | null
          email: string | null
          hourly_rate: number | null
          id: string | null
          join_date: string | null
          name: string | null
          nric: string | null
          payment_type: string | null
          phone: string | null
          position: string | null
          qualifications: Json | null
          residency_status: string | null
          resign_date: string | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_account?: string | null
          bank_name?: string | null
          base_salary?: number | null
          created_at?: string | null
          date_of_birth?: string | null
          department?: string | null
          display_name?: string | null
          email?: string | null
          hourly_rate?: number | null
          id?: string | null
          join_date?: string | null
          name?: string | null
          nric?: string | null
          payment_type?: string | null
          phone?: string | null
          position?: string | null
          qualifications?: Json | null
          residency_status?: string | null
          resign_date?: string | null
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          bank_account?: string | null
          bank_name?: string | null
          base_salary?: number | null
          created_at?: string | null
          date_of_birth?: string | null
          department?: string | null
          display_name?: string | null
          email?: string | null
          hourly_rate?: number | null
          id?: string | null
          join_date?: string | null
          name?: string | null
          nric?: string | null
          payment_type?: string | null
          phone?: string | null
          position?: string | null
          qualifications?: Json | null
          residency_status?: string | null
          resign_date?: string | null
          type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _access_branch_check: {
        Args: { p_branch_id: string; p_password: string }
        Returns: string
      }
      _access_branch_check_read: {
        Args: { p_branch_id: string; p_password: string }
        Returns: string
      }
      _access_report_rows: {
        Args: {
          p_branch?: string
          p_from: string
          p_search?: string
          p_to: string
        }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          category: string
          credit: number
          currency: string
          group_key: string
          group_label: string
          held_date: string
          invoice_id: string
          invoice_number: string
          item_id: string
          item_key: string
          item_label: string
          pending: number
          quantity: number
          refund: number
          report_date: string
          review: string
          student_id: string
          student_name: string
        }[]
      }
      _access_require_all: { Args: { p_password: string }; Returns: undefined }
      _access_scope: { Args: { p_password: string }; Returns: string }
      _access_scope_read: { Args: { p_password: string }; Returns: string }
      _activate_trial_for_invoice: {
        Args: { p_invoice: string }
        Returns: undefined
      }
      _approval_actor_ok: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      _auto_invoice_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _auto_payment_tallies: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["payments"]["Row"],
            Database["public"]["Tables"]["payments"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      _auto_verify_invoice_payments: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      _bank_apply_external: {
        Args: { p_by: string; p_invoice_id: string; p_txn_id: string }
        Returns: undefined
      }
      _bank_apply_match: {
        Args: {
          p_by: string
          p_payment_ids: string[]
          p_remember_payer?: boolean
          p_txn_id: string
        }
        Returns: undefined
      }
      _bank_external_candidates: {
        Args: { p_txn_id: string }
        Returns: {
          balance_due: number
          branch_id: string
          customer_name: string
          invoice_id: string
          invoice_number: string
          issue_date: string
          name_match: boolean
          payer_known: boolean
          ref_match: boolean
        }[]
      }
      _bank_name_key: { Args: { p: string }; Returns: string }
      _bank_norm_payer: { Args: { p: string }; Returns: string }
      _bank_receipt_groups: {
        Args: { p_txn_id: string }
        Returns: {
          all_verified: boolean
          any_linked: boolean
          group_key: string
          on_hold: boolean
          payment_ids: string[]
          recorded: number
          ref_match: boolean
          scanned: number
          time_match: boolean
        }[]
      }
      _bank_ref_match: { Args: { a: string; b: string }; Returns: boolean }
      _bank_txn_allocated: { Args: { p_txn_id: string }; Returns: number }
      _bank_txn_candidates: {
        Args: { p_txn_id: string }
        Returns: {
          amount: number
          branch_id: string
          exact_amount: boolean
          invoice_id: string
          invoice_number: string
          name_match: boolean
          payer_known: boolean
          payment_date: string
          payment_id: string
          payment_number: string
          proof_ref: string
          ref_match: boolean
          shortage: boolean
          student_id: string
          student_name: string
          time_match: boolean
          verified: boolean
        }[]
      }
      _branch_fees_external: {
        Args: { p_student_id: string }
        Returns: boolean
      }
      _callback_listed_for_action: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["public_chat_callback_requests"]["Row"],
            Database["public"]["Tables"]["public_chat_callback_requests"]["ComputedFields"]
          >
          p_dashboard: boolean
        }
        Returns: boolean
      }
      _cert_apply: { Args: { p_id: string }; Returns: undefined }
      _cert_can_manage: {
        Args: { p_password: string; p_student_id: string }
        Returns: boolean
      }
      _cert_can_view: {
        Args: { p_password: string; p_student_id: string }
        Returns: boolean
      }
      _claim_payment_reference: {
        Args: {
          p_details: Json
          p_key: string
          p_payment_id: string
          p_proof: string
        }
        Returns: string
      }
      _competition_category_quote: {
        Args: {
          p_coaching_required: boolean
          p_coaching_selected: boolean
          p_inclusive: boolean
          p_lines: Json
          p_rate: number
          p_selected: Json
        }
        Returns: Json
      }
      _coverage_for: {
        Args: { p_start: string; p_term_id: string; p_weeks: number }
        Returns: Json
      }
      _dan_conversion_check: {
        Args: {
          p_as_of?: string
          p_belt: string
          p_dob: string
          p_from: string
          p_last: string
          p_pre_poom?: string
          p_to: string
        }
        Returns: string
      }
      _delete_invoice_with_refund: {
        Args: {
          p_invoice_id: string
          p_refund?: boolean
          p_request_id?: string
          p_reviewer: string
        }
        Returns: number
      }
      _double_promotion_slot: { Args: { p_slot_id: string }; Returns: string }
      _double_testing_slot: {
        Args: {
          p_belt: string
          p_branch: string
          p_dob: string
          p_slot: string
        }
        Returns: string
      }
      _early_base: { Args: { p_branch_id: string }; Returns: number }
      _early_payment_deadline: { Args: { p_start: string }; Returns: string }
      _edit_item_metadata: { Args: { it: Json }; Returns: Json }
      _external_stock_move: {
        Args: { p_by: string; p_invoice: string; p_sign: number }
        Returns: undefined
      }
      _family_student_ids: { Args: { p_student_id: string }; Returns: string[] }
      _gp_sync_line: { Args: { p_product: string }; Returns: boolean }
      _grading_effective_belts: {
        Args: { p_reg_id: string }
        Returns: Record<string, unknown>
      }
      _grading_line_duplicate_of: {
        Args: { p_item_id: string }
        Returns: string
      }
      _grading_medical_route_reg: { Args: { p_id: string }; Returns: string }
      _grading_medical_route_sub: { Args: { p_id: string }; Returns: string }
      _grading_ready_state: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: Json
      }
      _grading_records: { Args: { p_student_id: string }; Returns: Json }
      _grading_resolve_slot: { Args: { p_item_id: string }; Returns: string }
      _grading_slot_term: {
        Args: { p_branch: string; p_slot: string }
        Returns: string
      }
      _grading_steps: {
        Args: { p_reg_id: string }
        Returns: {
          belt_from: string
          belt_to: string
          step: number
        }[]
      }
      _gst_inclusive: {
        Args: { p_country: string; p_on: string }
        Returns: boolean
      }
      _guards_collection_keys: { Args: { p_items: Json }; Returns: string[] }
      _hello_allowed_discounts: {
        Args: {
          p_plan: string
          p_student_id: string
          p_term_id: string
          p_weeks: number
        }
        Returns: Record<string, unknown>
      }
      _hello_items_fingerprint: { Args: { p_items: Json }; Returns: string }
      _hello_link_grading_item: { Args: { p_item_id: string }; Returns: string }
      _impl_copy_guards_product_branch_settings: {
        Args: {
          p_actor?: string
          p_copy_availability: boolean
          p_copy_prices: boolean
          p_source_branch_id: string
          p_target_branch_ids: string[]
        }
        Returns: {
          branches_updated: number
          items_copied: number
        }[]
      }
      _impl_delete_grading_slot: { Args: { p_id: string }; Returns: undefined }
      _impl_guards_products_for_branch_admin: {
        Args: { p_branch_id: string }
        Returns: {
          allowed_belt_levels: string[]
          default_price: number
          description: string
          is_available: boolean
          item_key: string
          item_type: string
          max_age: number
          min_age: number
          name: string
          price_override: number
          product_id: string
        }[]
      }
      _impl_invoice_limited_edit: {
        Args: {
          p_actor?: string
          p_changes: Json
          p_invoice_id: string
          p_password: string
        }
        Returns: Json
      }
      _impl_pay_public_chat_invoice: {
        Args: {
          p_client_ref: string
          p_invoice_ids: string[]
          p_payment_method: string
          p_proof_url: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          cash_amount: number
          credit_used: number
          payment_count: number
          total_amount: number
        }[]
      }
      _impl_resolve_payment_shortage: {
        Args: { p_action: string; p_note?: string; p_payment_id: string }
        Returns: undefined
      }
      _impl_save_studio_rental_agreement_template: {
        Args: { p_actor: string; p_text: string }
        Returns: undefined
      }
      _impl_set_class_product_age_range: {
        Args: {
          p_actor?: string
          p_max_age: number
          p_min_age: number
          p_product_id: string
        }
        Returns: undefined
      }
      _impl_set_class_product_branch_pricing: {
        Args: {
          p_actor?: string
          p_available: boolean
          p_branch_id: string
          p_price_override: number
          p_product_id: string
        }
        Returns: string
      }
      _impl_set_grading_slot_meta: {
        Args: {
          p_id: string
          p_is_hidden: boolean
          p_slot_kind: string
          p_term: number
          p_year: number
        }
        Returns: undefined
      }
      _impl_set_guards_product_branch_setting: {
        Args: {
          p_actor?: string
          p_available: boolean
          p_branch_id: string
          p_item_key: string
          p_price_override: number
          p_product_id: string
        }
        Returns: undefined
      }
      _impl_set_guards_product_restrictions: {
        Args: {
          p_actor?: string
          p_belts: string[]
          p_max_age: number
          p_min_age: number
          p_product_id: string
        }
        Returns: undefined
      }
      _impl_upsert_grading_slot: {
        Args: {
          p_available_branch_ids?: string[]
          p_belt_levels?: string[]
          p_branch_id: string
          p_end_time?: string
          p_grading_date: string
          p_grading_product_ids?: string[]
          p_id: string
          p_location?: string
          p_max_age?: number
          p_min_age?: number
          p_start_time?: string
          p_title?: string
        }
        Returns: string
      }
      _impl_upsert_studio_rental_settings: {
        Args: {
          p_branch_id: string
          p_deposit: number
          p_discounted: number
          p_enabled: boolean
          p_hourly: number
          p_threshold: number
        }
        Returns: undefined
      }
      _invoice_paid_and_verified: {
        Args: { p_invoice: string }
        Returns: boolean
      }
      _is_2027_t1: { Args: { p_start: string }; Returns: boolean }
      _journal_require_all: { Args: { p_password: string }; Returns: undefined }
      _le_sold: { Args: { p_id: string }; Returns: number }
      _le_sync_invoice: { Args: { p_inv: string }; Returns: undefined }
      _lesson_balance: {
        Args: {
          p_branch_id: string
          p_from: string
          p_student_id: string
          p_to: string
        }
        Returns: {
          available: number
          pending: number
          remaining: number
          unlimited: boolean
        }[]
      }
      _line_refund_gross: {
        Args: {
          p_cust: number
          p_disc: number
          p_qty: number
          p_rate: number
          p_tax: number
          p_total: number
          p_unit: number
        }
        Returns: number
      }
      _membership_adj_cleanup: {
        Args: { p_invoice_ids?: string[] }
        Returns: undefined
      }
      _membership_adj_release: {
        Args: { p_student: string }
        Returns: undefined
      }
      _membership_adj_revert: { Args: { p_adj: string }; Returns: undefined }
      _membership_exempt: { Args: { p_student: string }; Returns: boolean }
      _membership_live_lines: {
        Args: { p_student: string }
        Returns: {
          branch_id: string
          created_at: string
          invoice_id: string
          item_id: string
          lessons: number
          paid: boolean
          tier: string
          valid_to: string
          yr: number
        }[]
      }
      _membership_own_invoice: {
        Args: { p_item?: string; p_student: string; p_tier: string }
        Returns: string
      }
      _membership_price: {
        Args: { p_branch_id: string; p_on?: string; p_tier: string }
        Returns: number
      }
      _membership_sync: { Args: { p_student: string }; Returns: undefined }
      _membership_t1_invoice: {
        Args: { p_student_id: string }
        Returns: string
      }
      _membership_valid_to: {
        Args: {
          p_branch: string
          p_from: string
          p_lessons: number
          p_rule: string
          p_year: number
        }
        Returns: string
      }
      _merge_dob_near: { Args: { p_a: string; p_b: string }; Returns: boolean }
      _merge_name_sim: { Args: { p_a: string; p_b: string }; Returns: number }
      _merge_norm_name: {
        Args: { p_first: string; p_last: string }
        Returns: string
      }
      _merge_preview: {
        Args: { p_drops: string[]; p_keep: string }
        Returns: Json
      }
      _merge_sorted_name: { Args: { p_name: string }; Returns: string }
      _merge_student_rows: {
        Args: { p_ids: string[] }
        Returns: {
          attendance_count: number
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          enrollments_count: number
          first_name: string
          grading_count: number
          invoices_count: number
          last_activity_at: string
          last_name: string
          phone: string
          status: string
          student_id: string
          student_number: string
        }[]
      }
      _merge_students: {
        Args: {
          p_actor: string
          p_drops: string[]
          p_keep: string
          p_overrides: Json
        }
        Returns: Json
      }
      _next_belt: { Args: { p: string }; Returns: string }
      _next_grading_slot: {
        Args: {
          p_belt: string
          p_branch: string
          p_dob: string
          p_slot: string
        }
        Returns: string
      }
      _next_invoice_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _notif_actor: { Args: { p_password: string }; Returns: string }
      _overpayment_list: { Args: Record<PropertyKey, never>; Returns: Json }
      _overpayment_resolve: {
        Args: {
          p_action: string
          p_id: string
          p_invoice_id: string
          p_reason: string
          p_reviewer: string
          p_student_id: string
        }
        Returns: Json
      }
      _overpayment_targets: { Args: { p_id: string }; Returns: Json }
      _paid_at_sgt: { Args: { p: string }; Returns: string }
      _payment_checkout_key: {
        Args: {
          p_client_ref: string
          p_created_by: string
          p_invoice_id: string
          p_reference: string
        }
        Returns: string
      }
      _payment_counted_amount: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["payments"]["Row"],
            Database["public"]["Tables"]["payments"]["ComputedFields"]
          >
        }
        Returns: number
      }
      _payment_duplicate_of: {
        Args: { p_amount: number; p_details: Json; p_id: string }
        Returns: string
      }
      _payment_has_shared_proof: {
        Args: { p_payment_id: string }
        Returns: boolean
      }
      _payment_refresh_shared_notes: {
        Args: { p_proof_url: string }
        Returns: undefined
      }
      _payment_shared_note: { Args: { p_payment_id: string }; Returns: string }
      _payment_shortage_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          balance_due: number
          branch_id: string
          branch_name: string
          country: string
          created_at: string
          invoice_id: string
          invoice_number: string
          payment_id: string
          payment_method: string
          proof_url: string
          scanned_amount: number
          shortfall: number
          student_id: string
          student_name: string
        }[]
      }
      _paynow_settings: {
        Args: { p_branch_id: string }
        Returns: {
          account_name: string
          uen: string
        }[]
      }
      _payroll_guard: { Args: Record<PropertyKey, never>; Returns: undefined }
      _perth_check_pw: { Args: { p_password: string }; Returns: undefined }
      _perth_grade_rank: { Args: { p_grade: string }; Returns: number }
      _perth_name_match: {
        Args: {
          in_first: string
          in_last: string
          rec_first: string
          rec_last: string
        }
        Returns: boolean
      }
      _poom_dan_band: { Args: { p_belt: string }; Returns: unknown }
      _prepay_2027_locked: { Args: { p_on: string }; Returns: boolean }
      _prepay_cleanup: {
        Args: { p_invoice_ids?: string[] }
        Returns: undefined
      }
      _prepay_revert: { Args: { p_adj: string }; Returns: undefined }
      _product_term_price: {
        Args: { p_branch_id: string; p_product_id: string; p_term_id: string }
        Returns: number
      }
      _queue_overpayment: {
        Args: {
          p_actor?: string
          p_amount: number
          p_invoice_id: string
          p_origin: string
          p_ref: string
        }
        Returns: number
      }
      _refund_line_item: {
        Args: {
          p_actor: string
          p_item_id: string
          p_qty: number
          p_reason: string
        }
        Returns: number
      }
      _refund_line_items: {
        Args: {
          p_actor: string
          p_ids: Json
          p_quantities: Json
          p_reason: string
          p_strict: boolean
        }
        Returns: number
      }
      _remember_student_email: {
        Args: { p_email: string; p_student_id: string }
        Returns: undefined
      }
      _remember_student_phone: {
        Args: { p_phone: string; p_student_id: string }
        Returns: undefined
      }
      _report_cents: {
        Args: {
          p_after: number
          p_before: number
          p_total: number
          p_weight: number
        }
        Returns: number
      }
      _report_line_gross: {
        Args: {
          p_customer: number
          p_discount: number
          p_qty: number
          p_rate: number
          p_tax: number
          p_total: number
          p_unit: number
        }
        Returns: number
      }
      _report_month: {
        Args: { p_start: string; p_week: number }
        Returns: string
      }
      _resolve_chat_submission_invoice: {
        Args: {
          p_sub: Omit<
            Database["public"]["Tables"]["public_chat_payment_submissions"]["Row"],
            Database["public"]["Tables"]["public_chat_payment_submissions"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _resolve_public_student_term: {
        Args: { p_student_id: string }
        Returns: {
          class_type: string
          end_date: string
          enrollment_id: string
          start_date: string
          term_id: string
          term_name: string
        }[]
      }
      _scan_overpayment_refresh: { Args: { p_id: string }; Returns: undefined }
      _scan_payment_id: { Args: { p_details: Json }; Returns: string }
      _scan_transfer_ids: { Args: { p_id: string }; Returns: string[] }
      _school_fees_list_all: {
        Args: { p_branch_id?: string; p_status?: string }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          category: string
          contact_dob: string
          contact_email: string
          contact_name: string
          created_at: string
          extra_proofs: Json
          id: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          items: Json
          origin: string
          overpayment_request_status: string
          paid_total: number
          payment_id: string
          payment_method: string
          payment_number: string
          payment_verification_status: string
          proof_url: string
          reference_number: string
          scan_amount: number
          source: string
          status: string
          student_id: string
          student_name: string
        }[]
      }
      _school_fees_list_base: {
        Args: { p_branch_id?: string; p_status?: string }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          category: string
          contact_dob: string
          contact_email: string
          contact_name: string
          created_at: string
          extra_proofs: Json
          id: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          items: Json
          origin: string
          overpayment_request_status: string
          paid_total: number
          payment_id: string
          payment_method: string
          payment_number: string
          payment_verification_status: string
          proof_url: string
          reference_number: string
          scan_amount: number
          source: string
          status: string
          student_id: string
          student_name: string
        }[]
      }
      _scope_has: {
        Args: { p_branch: string; p_scope: string }
        Returns: boolean
      }
      _settings_guard: {
        Args: {
          p_branch_id: string
          p_password: string
          p_require_all?: boolean
        }
        Returns: undefined
      }
      _stock_adjust: {
        Args: {
          p_delta: number
          p_loc: string
          p_product: string
          p_reason: string
          p_size: string
        }
        Returns: undefined
      }
      _student_at_branch: {
        Args: { p_branch: string; p_student: string }
        Returns: boolean
      }
      _studio_rental_create_invoice: {
        Args: { p_by: string; p_id: string }
        Returns: string
      }
      _studio_rental_product: {
        Args: { p_name: string; p_sku: string }
        Returns: string
      }
      _studio_rental_quote: {
        Args: {
          p_branch_id: string
          p_email: string
          p_nric: string
          p_sessions: Json
        }
        Returns: Json
      }
      _sur_reviewer: { Args: { p_actor: string }; Returns: string }
      _tax_floor: { Args: { x: number }; Returns: number }
      _term_class_lines: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: {
          cov_end: string
          cov_start: string
          invoice_id: string
          item_id: string
          status: string
          weeks: number
        }[]
      }
      _term_coverage: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: Json
      }
      _term_coverage_from: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: string
      }
      _term_coverage_set: {
        Args: { p_student_ids: string[]; p_term_ids: string[] }
        Returns: {
          covered_from: string
          covered_until: string
          has_line: boolean
          paid_today: boolean
          paid_weeks: number
          required_weeks: number
          student_id: string
          term_id: string
          term_weeks: number
        }[]
      }
      _term_key: {
        Args: { p_name: string; p_term_number: number; p_year: number }
        Returns: number
      }
      _term_paid_weeks: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: number
      }
      _term_payment_status: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: string
      }
      _term_required_weeks: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: number
      }
      _term_teaching_weeks: {
        Args: { p_term_id: string }
        Returns: {
          wend: string
          wk: number
          wstart: string
        }[]
      }
      _timetable_runs_on: {
        Args: { p_date: string; p_dates: string[]; p_weekday: number }
        Returns: boolean
      }
      _validate_public_chat_session: {
        Args: {
          p_branch_id?: string
          p_session_id: string
          p_student_id: string
        }
        Returns: boolean
      }
      _video_grading_slot: { Args: { p_slot_id: string }; Returns: string }
      access_apply_draft_invoice_edit: {
        Args: { p_invoice_id: string; p_password: string; p_request: Json }
        Returns: undefined
      }
      access_attendance_add: {
        Args: {
          p_date: string
          p_force?: boolean
          p_password: string
          p_student_id: string
          p_timetable_id: string
        }
        Returns: Json
      }
      access_attendance_mark: {
        Args: { p_booking_id: string; p_password: string; p_status: string }
        Returns: undefined
      }
      access_attendance_remove: {
        Args: { p_booking_id: string; p_password: string }
        Returns: undefined
      }
      access_attendance_review: {
        Args: { p_approve: boolean; p_booking_id: string; p_password: string }
        Returns: undefined
      }
      access_attendance_settings: {
        Args: { p_branch_id: string; p_password: string }
        Returns: Json
      }
      access_attendance_students: {
        Args: {
          p_branch_id: string
          p_date?: string
          p_password: string
          p_search?: string
        }
        Returns: {
          available: number
          current_belt: string
          date_of_birth: string
          id: string
          name: string
          pending: number
          remaining: number
          status: string
          term_payment: string
          unlimited: boolean
        }[]
      }
      access_attendance_week: {
        Args: { p_branch_id: string; p_password: string; p_week_start: string }
        Returns: Json
      }
      access_bank_allocate: {
        Args: { p_allocations: Json; p_password: string; p_txn_id: string }
        Returns: Json
      }
      access_bank_check: { Args: { p_password: string }; Returns: boolean }
      access_bank_manual_search: {
        Args: {
          p_amount_max?: number
          p_amount_min?: number
          p_from?: string
          p_password: string
          p_text?: string
          p_to?: string
          p_txn_id: string
        }
        Returns: Json
      }
      access_bank_match: {
        Args: { p_password: string; p_payment_ids: string[]; p_txn_id: string }
        Returns: undefined
      }
      access_bank_match_external: {
        Args: { p_invoice_id: string; p_password: string; p_txn_id: string }
        Returns: undefined
      }
      access_bank_payer_delete: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_bank_payers: { Args: { p_password: string }; Returns: Json }
      access_bank_transactions: {
        Args: {
          p_from?: string
          p_password: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      access_bank_unmatch: {
        Args: { p_password: string; p_txn_id: string }
        Returns: undefined
      }
      access_bank_verified_ids: {
        Args: { p_ids: string[]; p_password: string }
        Returns: string[]
      }
      access_booking_edit_decide: {
        Args: { p_approve: boolean; p_id: string; p_password: string }
        Returns: undefined
      }
      access_branch_journal: {
        Args: {
          p_branch_id: string
          p_from: string
          p_password: string
          p_to: string
        }
        Returns: Json
      }
      access_branch_journal_delete: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_branch_journal_upsert: {
        Args: { p_entry: Json; p_password: string }
        Returns: string
      }
      access_branch_term_fees_external_set: {
        Args: { p_branch_id: string; p_password: string; p_value: boolean }
        Returns: undefined
      }
      access_calendar_term_setting: {
        Args: { p_branch_id: string; p_on?: boolean; p_password: string }
        Returns: boolean
      }
      access_can_manage_student: {
        Args: { p_password: string; p_student_id: string }
        Returns: boolean
      }
      access_claim_decide: {
        Args: { p_approve: boolean; p_id: number; p_password: string }
        Returns: undefined
      }
      access_class_type_set_color: {
        Args: {
          p_branch_id: string
          p_color: string
          p_id: string
          p_password: string
        }
        Returns: undefined
      }
      access_class_type_upsert: {
        Args: {
          p_branch_id: string
          p_id: string
          p_is_active?: boolean
          p_name: string
          p_password: string
        }
        Returns: string
      }
      access_conversion_status: {
        Args: { p_password: string; p_student_ids: string[] }
        Returns: Json
      }
      access_credit_refund_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: undefined
      }
      access_delete_draft_invoice: {
        Args: { p_invoice_id: string; p_password: string; p_reason?: string }
        Returns: undefined
      }
      access_deletion_approvals: { Args: { p_password: string }; Returns: Json }
      access_discount_override_mark_seen: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_discount_override_mark_seen_many: {
        Args: { p_ids: string[]; p_password: string }
        Returns: number
      }
      access_discount_overrides: {
        Args: { p_password: string }
        Returns: {
          branch_name: string
          created_at: string
          discount_amount: number
          id: string
          invoice_id: string
          invoice_number: string
          password_label: string
          product_name: string
          reason: string
          seen_at: string
          student_id: string
          student_name: string
          term_name: string
        }[]
      }
      access_extra_approvals: { Args: { p_password: string }; Returns: Json }
      access_failed_schedule_alerts: {
        Args: { p_password: string }
        Returns: Json
      }
      access_get_invoice_for_edit: {
        Args: { p_invoice_id: string; p_password: string }
        Returns: Json
      }
      access_grading_branch_score_settings_set: {
        Args: {
          p_branch_id: string
          p_extra_fields: string[]
          p_hide_body: boolean
          p_password: string
          p_print_scorecard: boolean
        }
        Returns: undefined
      }
      access_grading_deletion_decide: {
        Args: { p_approve: boolean; p_id: string; p_password: string }
        Returns: undefined
      }
      access_grading_override_mark_seen: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_grading_override_mark_seen_many: {
        Args: { p_ids: string[]; p_password: string }
        Returns: number
      }
      access_grading_overrides: {
        Args: { p_password: string }
        Returns: {
          branch_name: string
          created_at: string
          id: string
          invoice_id: string
          invoice_number: string
          paid_weeks: number
          password_label: string
          removed_at: string
          seen_at: string
          student_id: string
          student_name: string
          term_name: string
          term_weeks: number
        }[]
      }
      access_grading_slot_score_settings_set: {
        Args: {
          p_extra_fields: string[]
          p_hide_body: boolean
          p_password: string
          p_print_scorecard?: boolean
          p_slot_id: string
        }
        Returns: undefined
      }
      access_grading_term_fee_status: {
        Args: { p_password: string; p_student_id: string; p_term_id: string }
        Returns: Json
      }
      access_grading_term_status: {
        Args: { p_slot_ids: string[] }
        Returns: {
          ready: boolean
          slot_id: string
          student_id: string
          term_balance: number
          term_id: string
          term_label: string
          term_status: string
        }[]
      }
      access_held_receipts: { Args: { p_password: string }; Returns: Json }
      access_inventory_order_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: undefined
      }
      access_invoice_deletion_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_refund?: boolean
        }
        Returns: undefined
      }
      access_invoice_discount_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason: string
        }
        Returns: Json
      }
      access_invoice_edit_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: string
      }
      access_invoice_item_refund_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason: string
        }
        Returns: Json
      }
      access_invoice_limited_edit: {
        Args: {
          p_actor?: string
          p_changes: Json
          p_invoice_id: string
          p_password: string
        }
        Returns: Json
      }
      access_invoice_payments: {
        Args: { p_invoice_id: string; p_password: string }
        Returns: Json
      }
      access_invoice_set_coverage: {
        Args: {
          p_actor?: string
          p_item_id: string
          p_password: string
          p_start: string
        }
        Returns: Json
      }
      access_invoice_student_credit: {
        Args: { p_invoice_id: string; p_password: string }
        Returns: number
      }
      access_leave_decide: {
        Args: { p_approve: boolean; p_id: number; p_password: string }
        Returns: undefined
      }
      access_lesson_plan_delete: {
        Args: { p_password: string; p_plan_id: string }
        Returns: undefined
      }
      access_lesson_plan_save: {
        Args: { p_password: string; p_plan: Json }
        Returns: string
      }
      access_lesson_plans: {
        Args: { p_branch_id: string; p_password: string }
        Returns: Json
      }
      access_limited_edition_delete: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_limited_edition_list: {
        Args: { p_password: string }
        Returns: Json[]
      }
      access_limited_edition_upsert: {
        Args: { p_password: string; p_row: Json }
        Returns: string
      }
      access_list_chat_messages: { Args: { p_password: string }; Returns: Json }
      access_list_payment_shortages: {
        Args: { p_password: string }
        Returns: {
          amount: number
          balance_due: number
          branch_id: string
          branch_name: string
          country: string
          created_at: string
          invoice_id: string
          invoice_number: string
          payment_id: string
          payment_method: string
          proof_url: string
          scanned_amount: number
          shortfall: number
          student_id: string
          student_name: string
        }[]
      }
      access_membership_payments: {
        Args: { p_password: string; p_year?: number }
        Returns: {
          balance_due: number
          branch_id: string
          branch_name: string
          country: string
          currency: string
          invoice_date: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          line_amount: number
          list_price: number
          membership_id: string
          membership_year: number
          paid_term1: boolean
          payment_amount: number
          payment_date: string
          payment_id: string
          payment_method: string
          payment_scan_amount: number
          payment_status: string
          private_lessons_total: number
          private_lessons_used: number
          proof_url: string
          status: string
          student_id: string
          student_name: string
          student_status: string
          tier: string
          valid_to: string
        }[]
      }
      access_membership_use_lesson: {
        Args: { p_delta: number; p_id: string; p_password: string }
        Returns: Json
      }
      access_memberships_list: {
        Args: { p_password: string; p_student_ids: string[] }
        Returns: {
          branch_id: string
          id: string
          invoice_id: string
          invoice_status: string
          membership_year: number
          private_lessons_total: number
          private_lessons_used: number
          student_id: string
          tier: string
          valid_to: string
        }[]
      }
      access_merge_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: Json
      }
      access_mute_unpaid_setting: {
        Args: { p_branch_id: string; p_muted?: boolean; p_password: string }
        Returns: boolean
      }
      access_notice_delete: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_notice_reorder: {
        Args: { p_ids: string[]; p_password: string }
        Returns: undefined
      }
      access_notice_set_active: {
        Args: { p_active: boolean; p_id: string; p_password: string }
        Returns: undefined
      }
      access_notice_upsert: {
        Args: { p_password: string; p_row: Json }
        Returns: string
      }
      access_notices_list: {
        Args: { p_password: string }
        Returns: {
          attachment_name: string | null
          attachment_url: string | null
          content: string | null
          created_at: string | null
          created_by_branch_id: string | null
          created_by_email: string
          delete_on: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          link: string | null
          payment_amount: number | null
          payment_product_id: string | null
          payment_variant: string | null
          sort_order: number
          subject: string
          target_age_max: number | null
          target_age_min: number | null
          target_belt_levels: string[] | null
          target_branches: string[] | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "notices"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      access_ops_approvals: { Args: { p_password: string }; Returns: Json }
      access_ops2_approvals: { Args: { p_password: string }; Returns: Json }
      access_overpayment_decide: {
        Args: {
          p_action: string
          p_id: string
          p_invoice_id?: string
          p_password: string
          p_reason?: string
          p_student_id?: string
        }
        Returns: Json
      }
      access_overpayment_requests: {
        Args: { p_password: string }
        Returns: Json
      }
      access_overpayment_targets: {
        Args: { p_id: string; p_password: string }
        Returns: Json
      }
      access_password_delete: {
        Args: { p_key: string; p_password: string }
        Returns: undefined
      }
      access_password_last_used: {
        Args: { p_password: string }
        Returns: {
          password_key: string
          unlocked_at: string
        }[]
      }
      access_password_list: {
        Args: { p_password: string }
        Returns: {
          branch_ids: string[]
          is_all: boolean
          is_self: boolean
          label: string
          password_key: string
        }[]
      }
      access_password_save: {
        Args: {
          p_all: boolean
          p_branch_ids: string[]
          p_key: string
          p_label: string
          p_new_password: string
          p_password: string
        }
        Returns: string
      }
      access_payment_deletion_decide: {
        Args: { p_approve: boolean; p_id: string; p_password: string }
        Returns: undefined
      }
      access_pending_approvals: { Args: { p_password: string }; Returns: Json }
      access_pending_certificates: {
        Args: { p_password: string }
        Returns: Json
      }
      access_product_term_price_delete: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      access_product_term_price_set: {
        Args: {
          p_branch_id: string
          p_from_term: number
          p_from_year: number
          p_password: string
          p_price: number
          p_product_id: string
        }
        Returns: string
      }
      access_product_term_prices_bulk_set: {
        Args: {
          p_from_term: number
          p_from_year: number
          p_password: string
          p_rows: Json
        }
        Returns: number
      }
      access_progress_card_get: {
        Args: { p_password: string; p_student_id: string; p_term_id: string }
        Returns: Json
      }
      access_progress_card_list: {
        Args: { p_branch_id: string; p_password: string; p_term_ids: string[] }
        Returns: Json
      }
      access_progress_card_upsert: {
        Args: {
          p_password: string
          p_row: Json
          p_student_id: string
          p_term_id: string
        }
        Returns: string
      }
      access_progress_cards_for_students: {
        Args: { p_password: string; p_student_ids: string[] }
        Returns: Json
      }
      access_progress_report: {
        Args: { p_branch_id: string; p_password: string; p_term_ids: string[] }
        Returns: Json
      }
      access_progress_settings: {
        Args: { p_branch_id: string; p_enabled?: boolean; p_password: string }
        Returns: boolean
      }
      access_record_payment: {
        Args: {
          p_amount: number
          p_client_ref?: string
          p_date: string
          p_invoice_id: string
          p_method: string
          p_notes: string
          p_password: string
          p_proof_url: string
          p_reference: string
        }
        Returns: string
      }
      access_refund_rental_deposit: {
        Args: {
          p_invoice_id: string
          p_note?: string
          p_password: string
          p_refund_date?: string
        }
        Returns: Json
      }
      access_resolve_chat_message: {
        Args: { p_id: string; p_note: string; p_password: string }
        Returns: undefined
      }
      access_resolve_payment_shortage: {
        Args: {
          p_action: string
          p_note?: string
          p_password: string
          p_payment_id: string
        }
        Returns: undefined
      }
      access_review_certificate: {
        Args: {
          p_approve: boolean
          p_id: string
          p_issue_date?: string
          p_password: string
          p_rank?: string
          p_reason?: string
          p_series?: string
        }
        Returns: Json
      }
      access_sales_report: {
        Args: {
          p_branch?: string
          p_from: string
          p_group?: string
          p_item?: string
          p_limit?: number
          p_page?: number
          p_password: string
          p_search?: string
          p_to: string
        }
        Returns: Json
      }
      access_set_ready_for_grading: {
        Args: {
          p_fee_override?: boolean
          p_password: string
          p_ready: boolean
          p_student_id: string
          p_term_id: string
        }
        Returns: Json
      }
      access_set_student_employee: {
        Args: { p_password: string; p_student_id: string; p_value: boolean }
        Returns: undefined
      }
      access_staff_approvals: { Args: { p_password: string }; Returns: Json }
      access_staff_on_duty: {
        Args: { p_date: string; p_password: string }
        Returns: Json
      }
      access_student_branch_set: {
        Args: {
          p_branch_id: string
          p_on: boolean
          p_password: string
          p_student_id: string
        }
        Returns: undefined
      }
      access_student_grading_records: {
        Args: { p_password: string; p_student_id: string }
        Returns: Json
      }
      access_student_invoice_dues: {
        Args: { p_student_ids: string[]; p_term_id?: string }
        Returns: {
          other_unpaid_oldest: string
          other_unpaid_total: number
          student_id: string
          term_invoice_date: string
        }[]
      }
      access_student_merge_preview: {
        Args: { p_drop_ids: string[]; p_keep_id: string; p_password: string }
        Returns: Json
      }
      access_student_merge_search: {
        Args: { p_dob?: string; p_password: string; p_query: string }
        Returns: {
          attendance_count: number
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          enrollments_count: number
          first_name: string
          grading_count: number
          invoices_count: number
          last_activity_at: string
          last_name: string
          phone: string
          score: number
          status: string
          student_id: string
          student_number: string
        }[]
      }
      access_submission_deletion_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: undefined
      }
      access_submission_edit_approvals: {
        Args: { p_password: string }
        Returns: Json
      }
      access_submission_edit_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_note?: string
          p_password: string
        }
        Returns: undefined
      }
      access_submit_invoice_adjustment: {
        Args: {
          p_actor?: string
          p_invoice_id: string
          p_password: string
          p_request: Json
        }
        Returns: string
      }
      access_term_break_save: {
        Args: {
          p_delete?: boolean
          p_end: string
          p_id: string
          p_name: string
          p_password: string
          p_start: string
          p_term_id: string
        }
        Returns: undefined
      }
      access_term_upsert: {
        Args: { p_password: string; p_row: Json }
        Returns: string
      }
      access_timetable_upsert: {
        Args: { p_password: string; p_row: Json }
        Returns: string
      }
      access_transfer_decide: {
        Args: { p_approve: boolean; p_id: string; p_password: string }
        Returns: undefined
      }
      access_trial_request_set_status: {
        Args: { p_id: string; p_password: string; p_status: string }
        Returns: undefined
      }
      access_trial_requests: {
        Args: { p_password: string }
        Returns: {
          branch_id: string
          branch_name: string
          contact_email: string
          contact_name: string
          contact_phone: string
          created_at: string
          id: string
          participant_dob: string
          participant_name: string
          remarks: string
          source: string
          status: string
        }[]
      }
      access_unlock: { Args: { p_password: string }; Returns: Json }
      access_withdrawal_decide: {
        Args: {
          p_approve: boolean
          p_id: string
          p_password: string
          p_reason?: string
        }
        Returns: undefined
      }
      add_password_to_history: {
        Args: { p_email: string; p_hash: string; p_salt: string }
        Returns: undefined
      }
      admin_add_school_fees_extra_proof: {
        Args: {
          p_amount: number
          p_id: string
          p_source: string
          p_url: string
        }
        Returns: undefined
      }
      admin_append_competition_grading_cards: {
        Args: { p_id: string; p_new_urls: string[] }
        Returns: string[]
      }
      admin_competition_submission_delete_context: {
        Args: { p_id: string }
        Returns: {
          invoice_number: string
          student_matched: boolean
          student_name: string
        }[]
      }
      admin_convert_duplicate_grading_to_credit: {
        Args: { p_actor: string; p_id: string }
        Returns: number
      }
      admin_copy_guards_product_branch_settings: {
        Args: {
          p_actor?: string
          p_copy_availability: boolean
          p_copy_prices: boolean
          p_password?: string
          p_source_branch_id: string
          p_target_branch_ids: string[]
        }
        Returns: {
          branches_updated: number
          items_copied: number
        }[]
      }
      admin_correct_submission_match: {
        Args: {
          p_actor?: string
          p_event_id: string
          p_new_student_id?: string
        }
        Returns: Json
      }
      admin_create_seminar_invoice: {
        Args: { p_id: string; p_verified_by: string }
        Returns: string
      }
      admin_create_student_for_grading: {
        Args: {
          p_branch_id: string
          p_current_belt?: string
          p_date_of_birth?: string
          p_email?: string
          p_first_name: string
          p_last_name: string
        }
        Returns: string
      }
      admin_create_student_public: {
        Args: {
          p_actor?: string
          p_branch_id?: string
          p_current_belt?: string
          p_date_of_birth?: string
          p_email?: string
          p_first_name: string
          p_force?: boolean
          p_gender?: string
          p_last_name?: string
          p_phone?: string
          p_status?: string
        }
        Returns: string
      }
      admin_delete_competition_event: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_competition_extra_line_preset: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_competition_submission: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_grading_registration: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_grading_slot: {
        Args: { p_id: string; p_password?: string }
        Returns: undefined
      }
      admin_delete_grading_submission: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_guards_purchase: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_school_fees_submission: {
        Args: { p_deleted_by?: string; p_id: string }
        Returns: undefined
      }
      admin_delete_seminar_event: { Args: { p_id: string }; Returns: undefined }
      admin_delete_seminar_submission: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_grading_row_delete_context: {
        Args: { p_id: string; p_source: string }
        Returns: {
          invoice_number: string
          student_matched: boolean
          student_name: string
        }[]
      }
      admin_guards_purchase_delete_context: {
        Args: { p_id: string }
        Returns: {
          invoice_number: string
          student_matched: boolean
          student_name: string
        }[]
      }
      admin_import_competition_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: string
      }
      admin_import_grading_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: string
      }
      admin_import_seminar_submission_student: {
        Args: { p_created_by: string; p_id: string }
        Returns: string
      }
      admin_list_competition_extra_line_presets: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          default_amount: number
          display_order: number
          id: string
          is_active: boolean
          name: string
          requires_weight: boolean
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "competition_extra_line_presets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_grading_products: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      admin_list_grading_slots: {
        Args: Record<PropertyKey, never>
        Returns: {
          available_branch_ids: string[]
          belt_levels: string[]
          branch_id: string
          branch_name: string
          end_time: string
          grading_date: string
          grading_product_ids: string[]
          grading_term: number
          grading_year: number
          id: string
          is_hidden: boolean
          location: string
          max_age: number
          min_age: number
          registration_count: number
          slot_kind: string
          start_time: string
          title: string
        }[]
      }
      admin_list_payment_shortages: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          balance_due: number
          branch_id: string
          branch_name: string
          country: string
          created_at: string
          invoice_id: string
          invoice_number: string
          payment_id: string
          payment_method: string
          proof_url: string
          scanned_amount: number
          shortfall: number
          student_id: string
          student_name: string
        }[]
      }
      admin_mark_seminar_collected: {
        Args: { p_by: string; p_collected: boolean; p_id: string }
        Returns: undefined
      }
      admin_match_competition_submission: {
        Args: { p_id: string; p_student_id: string }
        Returns: undefined
      }
      admin_match_grading_submission: {
        Args: { p_id: string; p_student_id: string }
        Returns: undefined
      }
      admin_match_school_fees_submission: {
        Args: { p_id: string; p_matched_by?: string; p_student_id: string }
        Returns: {
          invoice_id: string
          invoice_number: string
          payment_number: string
        }[]
      }
      admin_match_seminar_submission: {
        Args: { p_id: string; p_student_id: string }
        Returns: undefined
      }
      admin_overpayment_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_overpayment_targets: { Args: { p_id: string }; Returns: Json }
      admin_perth_search_students: {
        Args: { p_password: string; p_query: string }
        Returns: {
          current_belt: string
          date_of_birth: string
          first_name: string
          id: string
          last_name: string
          status: string
          student_number: string
        }[]
      }
      admin_perth_set_proof: {
        Args: {
          p_amount?: number
          p_details?: Json
          p_id: string
          p_password: string
          p_proof_url: string
          p_status?: string
        }
        Returns: undefined
      }
      admin_perth_upsert_registration: {
        Args: {
          p: Json
          p_id: string
          p_override_cap?: boolean
          p_password: string
        }
        Returns: string
      }
      admin_recalc_invoice: {
        Args: { p_invoice_id: string }
        Returns: undefined
      }
      admin_refund_line_items: {
        Args: { p_item_ids: string[]; p_quantities?: Json; p_reason: string }
        Returns: number
      }
      admin_reject_accessory_submission: {
        Args: { p_id: string; p_reason: string; p_reviewed_by: string }
        Returns: undefined
      }
      admin_reject_competition_submission: {
        Args: { p_id: string; p_reason: string; p_reviewed_by: string }
        Returns: undefined
      }
      admin_reject_grading_submission: {
        Args: { p_id: string; p_reason: string; p_reviewed_by: string }
        Returns: undefined
      }
      admin_reject_school_fees_submission: {
        Args: { p_id: string; p_reason?: string; p_reviewed_by?: string }
        Returns: undefined
      }
      admin_reject_seminar_submission: {
        Args: { p_id: string; p_reason: string; p_reviewed_by: string }
        Returns: undefined
      }
      admin_remember_school_fees_contact: {
        Args: { p_student_id: string; p_submission_id: string }
        Returns: undefined
      }
      admin_remember_student_contact: {
        Args: { p_email?: string; p_phone?: string; p_student_id: string }
        Returns: undefined
      }
      admin_replace_competition_grading_card_at: {
        Args: { p_id: string; p_index: number; p_new_url: string }
        Returns: string[]
      }
      admin_replace_guards_proof: {
        Args: { p_id: string; p_proof_url: string }
        Returns: undefined
      }
      admin_replace_school_fees_proof: {
        Args: { p_id: string; p_proof_url: string }
        Returns: undefined
      }
      admin_reset_password: {
        Args: {
          new_password_hash: string
          new_salt: string
          target_email: string
        }
        Returns: undefined
      }
      admin_resolve_overpayment: {
        Args: {
          p_action: string
          p_id: string
          p_invoice_id?: string
          p_reason?: string
          p_student_id?: string
        }
        Returns: Json
      }
      admin_resolve_payment_shortage: {
        Args: { p_action: string; p_note?: string; p_payment_id: string }
        Returns: undefined
      }
      admin_reverse_student_credit: {
        Args: { p_credit_id: string; p_reason: string }
        Returns: string
      }
      admin_review_studio_rental: {
        Args: { p_by: string; p_id: string; p_note?: string; p_status: string }
        Returns: undefined
      }
      admin_save_competition_pricing_event: {
        Args: { p_event: Json; p_password?: string }
        Returns: string
      }
      admin_save_studio_rental_agreement_template: {
        Args: { p_actor: string; p_password?: string; p_text: string }
        Returns: undefined
      }
      admin_school_fees_delete_context: {
        Args: { p_id: string }
        Returns: Json
      }
      admin_search_students_for_grading: {
        Args: { p_query: string }
        Returns: {
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          full_name: string
          id: string
          student_number: string
        }[]
      }
      admin_seminar_submission_delete_context: {
        Args: { p_id: string }
        Returns: {
          invoice_number: string
          package_label: string
          student_name: string
        }[]
      }
      admin_set_class_product_age_range: {
        Args: {
          p_actor?: string
          p_max_age: number
          p_min_age: number
          p_password?: string
          p_product_id: string
        }
        Returns: undefined
      }
      admin_set_class_product_branch_pricing: {
        Args: {
          p_actor?: string
          p_available: boolean
          p_branch_id: string
          p_password?: string
          p_price_override: number
          p_product_id: string
        }
        Returns: string
      }
      admin_set_competition_event_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      admin_set_competition_event_deadline: {
        Args: { p_deadline: string; p_id: string }
        Returns: undefined
      }
      admin_set_competition_event_form_options: {
        Args: {
          p_id: string
          p_require_one_option: boolean
          p_tshirt_size_enabled: boolean
        }
        Returns: undefined
      }
      admin_set_competition_event_gst: {
        Args: { p_gst_inclusive: boolean; p_id: string }
        Returns: undefined
      }
      admin_set_competition_grading_cards: {
        Args: { p_id: string; p_urls: string[] }
        Returns: undefined
      }
      admin_set_grading_slot_meta: {
        Args: {
          p_id: string
          p_is_hidden: boolean
          p_password?: string
          p_slot_kind: string
          p_term: number
          p_year: number
        }
        Returns: undefined
      }
      admin_set_guards_product_branch_setting: {
        Args: {
          p_actor?: string
          p_available: boolean
          p_branch_id: string
          p_item_key: string
          p_password?: string
          p_price_override: number
          p_product_id: string
        }
        Returns: undefined
      }
      admin_set_guards_product_restrictions: {
        Args: {
          p_actor?: string
          p_belts: string[]
          p_max_age: number
          p_min_age: number
          p_password?: string
          p_product_id: string
        }
        Returns: undefined
      }
      admin_set_seminar_event_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      admin_update_competition_poomsae: {
        Args: { p_id: string; p_poomsae_1: string; p_poomsae_2: string }
        Returns: undefined
      }
      admin_update_competition_submission_categories: {
        Args: { p_category_ids: string[]; p_id: string }
        Returns: undefined
      }
      admin_update_grading_registration_branch: {
        Args: { p_branch_id: string; p_registration_id: string }
        Returns: boolean
      }
      admin_update_grading_registration_display_name: {
        Args: { p_display_name: string; p_registration_id: string }
        Returns: undefined
      }
      admin_update_grading_registration_slot: {
        Args: { p_registration_id: string; p_slot_id: string }
        Returns: undefined
      }
      admin_update_grading_registration_student: {
        Args: { p_registration_id: string; p_student_id: string }
        Returns: undefined
      }
      admin_update_grading_remark: {
        Args: { p_registration_id: string; p_remark: string }
        Returns: undefined
      }
      admin_update_grading_result: {
        Args: { p_registration_id: string; p_result: string }
        Returns: undefined
      }
      admin_update_grading_scorecard: {
        Args: { p_label: string; p_registration_id: string; p_value: string }
        Returns: Json
      }
      admin_update_grading_submission_branch: {
        Args: { p_branch_id: string; p_submission_id: string }
        Returns: undefined
      }
      admin_update_grading_submission_display_name: {
        Args: { p_display_name: string; p_submission_id: string }
        Returns: undefined
      }
      admin_update_grading_submission_remark: {
        Args: { p_remark: string; p_submission_id: string }
        Returns: undefined
      }
      admin_update_grading_submission_result: {
        Args: { p_result: string; p_submission_id: string }
        Returns: undefined
      }
      admin_update_grading_submission_slot: {
        Args: { p_id: string; p_slot_id: string }
        Returns: undefined
      }
      admin_update_school_fees_row: {
        Args: {
          p_actor: string
          p_amount: number
          p_email: string
          p_id: string
          p_payment_method: string
          p_reason: string
          p_source: string
        }
        Returns: string
      }
      admin_update_student_basic: {
        Args: {
          p_actor: string
          p_alt_emails?: string[]
          p_alt_phones?: string[]
          p_belt: string
          p_branch_id: string
          p_clear_belt?: boolean
          p_clear_email?: boolean
          p_clear_phone?: boolean
          p_date_of_birth?: string
          p_email?: string
          p_first_name?: string
          p_last_name?: string
          p_phone?: string
          p_poom_dan_stage?: number
          p_set_poom_dan_stage?: boolean
          p_status: string
          p_student_id: string
        }
        Returns: undefined
      }
      admin_update_student_certificate_name: {
        Args: { p_certificate_name: string; p_student_id: string }
        Returns: undefined
      }
      admin_update_student_names: {
        Args: {
          p_actor: string
          p_certificate_name: string
          p_display_name: string
          p_student_id: string
        }
        Returns: undefined
      }
      admin_upsert_competition_event:
        | {
            Args: {
              p_coaching_amount: number
              p_coaching_label: string
              p_coaching_required?: boolean
              p_display_order: number
              p_extra_lines: Json
              p_id: string
              p_indemnity_clause: string
              p_indemnity_template_name?: string
              p_indemnity_template_url?: string
              p_is_active: boolean
              p_name: string
              p_require_indemnity_form: boolean
              p_require_passport: boolean
              p_require_photo: boolean
            }
            Returns: string
          }
        | {
            Args: {
              p_coaching_amount: number
              p_coaching_label: string
              p_coaching_required?: boolean
              p_display_order: number
              p_extra_lines: Json
              p_id: string
              p_indemnity_clause: string
              p_indemnity_template_name?: string
              p_indemnity_template_url?: string
              p_is_active: boolean
              p_name: string
              p_require_grading_card?: boolean
              p_require_indemnity_form: boolean
              p_require_passport: boolean
              p_require_photo: boolean
            }
            Returns: string
          }
      admin_upsert_competition_extra_line_preset: {
        Args: {
          p_default_amount: number
          p_display_order: number
          p_id: string
          p_is_active: boolean
          p_name: string
          p_requires_weight: boolean
        }
        Returns: string
      }
      admin_upsert_grading_slot: {
        Args: {
          p_available_branch_ids: string[]
          p_belt_levels: string[]
          p_branch_id: string
          p_end_time: string
          p_grading_date: string
          p_grading_product_ids: string[]
          p_id: string
          p_location: string
          p_max_age: number
          p_min_age: number
          p_password?: string
          p_start_time: string
          p_title: string
        }
        Returns: string
      }
      admin_upsert_seminar_event: {
        Args: {
          p_belts?: string[]
          p_branch_ids?: string[]
          p_display_order: number
          p_id: string
          p_indemnity_clause?: string
          p_indemnity_template_name?: string
          p_indemnity_template_url?: string
          p_is_active: boolean
          p_min_packages?: number
          p_multi_package_discount?: boolean
          p_name: string
          p_packages: Json
          p_require_grading_card?: boolean
          p_require_passport?: boolean
          p_require_photo?: boolean
        }
        Returns: string
      }
      admin_upsert_studio_rental_settings: {
        Args: {
          p_branch_id: string
          p_deposit: number
          p_discounted: number
          p_enabled: boolean
          p_hourly: number
          p_password?: string
          p_threshold: number
        }
        Returns: undefined
      }
      admin_verify_accessory_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: Json
      }
      admin_verify_competition_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: undefined
      }
      admin_verify_grading_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: undefined
      }
      admin_verify_school_fees_submission: {
        Args: { p_id: string; p_verified_by?: string }
        Returns: undefined
      }
      admin_verify_seminar_submission: {
        Args: { p_id: string; p_verified_by: string }
        Returns: undefined
      }
      apply_hello_credit_to_competition: {
        Args: {
          p_session_id: string
          p_student_id: string
          p_submission_id: string
        }
        Returns: number
      }
      apply_scanned_payment_amount: {
        Args: { p_password: string; p_payment_id: string }
        Returns: string
      }
      apply_student_credit_to_invoice: {
        Args: {
          p_amount: number
          p_client_ref?: string
          p_invoice_id: string
          p_password?: string
        }
        Returns: string
      }
      approve_public_student_registration: {
        Args: { p_actor?: string; p_id: string }
        Returns: string
      }
      approve_public_student_update_request: {
        Args: { p_actor?: string; p_id: string }
        Returns: undefined
      }
      approve_scanned_payment_amount: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      approve_student_merge_request: {
        Args: { p_actor: string; p_request_id: string }
        Returns: Json
      }
      approve_submission_deletion_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      approve_submission_edit_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      attach_public_chat_planned_schedule: {
        Args: {
          p_branch_id: string
          p_invoice_id: string
          p_product_id: string
          p_session_id: string
          p_slots: Json
          p_student_id: string
          p_term_id: string
        }
        Returns: number
      }
      auto_inactivate_stale_trials: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      calculate_annual_leave_entitlement: {
        Args: { employee_id: string; reference_year?: number }
        Returns: {
          base_annual_leave: number
          final_annual_leave: number
          medical_leave: number
          monday_holiday_bonus: number
          service_bonus_days: number
          total_annual_leave: number
          years_of_service: number
        }[]
      }
      calculate_unused_leave_for_encashment: {
        Args: { employee_id: string; reference_year?: number }
        Returns: {
          total_entitlement: number
          total_used: number
          unused_annual_leave: number
        }[]
      }
      calculate_years_of_service: {
        Args: { join_date: string; reference_date?: string }
        Returns: number
      }
      can_subscribe_topic: { Args: { _topic: string }; Returns: boolean }
      cancel_external_invoice: {
        Args: { p_invoice_id: string; p_password: string; p_reason: string }
        Returns: string
      }
      check_employee_admin_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      check_password_history: {
        Args: { p_email: string; p_new_hash: string }
        Returns: boolean
      }
      check_perth_gaonhae_student: {
        Args: { p_dob: string; p_first: string; p_last: string }
        Returns: boolean
      }
      check_public_submission_duplicate: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_email: string
          p_first_name: string
          p_last_name: string
          p_source: string
        }
        Returns: {
          amount: number
          created_at: string
          editable: boolean
          record_id: string
          reference_number: string
          status: string
        }[]
      }
      consume_credit_hold: {
        Args: { p_actor?: string; p_invoice_id: string }
        Returns: undefined
      }
      convert_invoice_edit_overpayment_to_credit: {
        Args: { p_actor?: string; p_invoice_id: string }
        Returns: number
      }
      create_access_invoice: { Args: { p_payload: Json }; Returns: Json }
      create_external_invoice: {
        Args: { p_password: string; p_payload: Json }
        Returns: Json
      }
      create_public_chat_callback: {
        Args: {
          p_branch_id: string
          p_contact_email?: string
          p_contact_phone?: string
          p_date_of_birth?: string
          p_first_name?: string
          p_gender?: string
          p_last_name?: string
          p_matched_student_id?: string
          p_message?: string
          p_name: string
          p_outcome?: string
          p_preferred_time?: string
          p_session_id: string
          p_type: string
        }
        Returns: string
      }
      create_public_chat_session: {
        Args: {
          p_branch_id: string
          p_date_of_birth: string
          p_email?: string
          p_first_name: string
          p_gender?: string
          p_last_name: string
          p_phone?: string
        }
        Returns: string
      }
      delete_perth_event_registration: {
        Args: { p_id: string; p_password: string }
        Returns: boolean
      }
      email_portal_record: {
        Args: { p_email: string }
        Returns: {
          display_name: string
          kind: string
          record_id: string
        }[]
      }
      find_competition_submission_student_matches: {
        Args: { p_id: string }
        Returns: {
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          full_name: string
          reason: string
          score: number
          student_id: string
          student_number: string
        }[]
      }
      find_duplicate_students: {
        Args: { p_criteria?: Json }
        Returns: {
          group_key: string
          last_activity_at: string
          match_reason: string
          student_id: string
        }[]
      }
      find_grading_submission_student_matches: {
        Args: { p_id: string }
        Returns: {
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          full_name: string
          reason: string
          score: number
          student_id: string
          student_number: string
        }[]
      }
      find_school_fees_submission_student_matches: {
        Args: { p_id: string }
        Returns: {
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          full_name: string
          reason: string
          score: number
          student_id: string
          student_number: string
        }[]
      }
      find_seminar_submission_student_matches: {
        Args: { p_id: string }
        Returns: {
          branch_id: string
          current_belt: string
          date_of_birth: string
          email: string
          full_name: string
          reason: string
          score: number
          student_id: string
          student_number: string
        }[]
      }
      force_book_eldon_slots: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      force_book_ryan_slots: { Args: Record<PropertyKey, never>; Returns: Json }
      generate_chat_payment_reference: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_grading_payment_reference: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_payment_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_student_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_access_invoice_catalog: {
        Args: { p_branch_id?: string }
        Returns: Json
      }
      get_access_student_payment_summary: {
        Args: { p_branch_id?: string }
        Returns: {
          branch_id: string
          branch_name: string
          current_count: number
          no_invoice_count: number
          paid_count: number
          unpaid_count: number
        }[]
      }
      get_admin_access_for_auth: {
        Args: { p_employee_id: string }
        Returns: {
          attendance: boolean
          claims: boolean
          employees: boolean
          leave_management: boolean
          payroll: boolean
          reports: boolean
          slot_booking: boolean
          slotBooking: boolean
        }[]
      }
      get_branch_unit_prices: {
        Args: { p_branch_id: string }
        Returns: {
          product_id: string
          unit_price: number
        }[]
      }
      get_class_products_for_branch_admin: {
        Args: { p_branch_id: string }
        Returns: {
          base_price: number
          description: string
          is_available: boolean
          max_age: number
          min_age: number
          price_override: number
          product_id: string
          product_name: string
          rule_id: string
        }[]
      }
      get_competition_tshirt_sizes: {
        Args: Record<PropertyKey, never>
        Returns: {
          submission_id: string
          tshirt_size: string
        }[]
      }
      get_current_employee_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_student_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_eligible_employees_with_entitlements: {
        Args: { reference_year?: number }
        Returns: {
          base_annual_leave: number
          email: string
          employee_id: string
          employee_name: string
          employee_position: string
          employee_type: string
          final_annual_leave: number
          join_date: string
          medical_leave: number
          monday_holiday_bonus: number
          service_bonus_days: number
          total_annual_leave: number
          years_of_service: number
        }[]
      }
      get_employee_by_email_for_auth: {
        Args: { p_email: string }
        Returns: {
          address: string
          bank_account: string
          bank_name: string
          base_salary: number
          date_of_birth: string
          department: string
          display_name: string
          email: string
          first_name: string
          hourly_rate: number
          id: string
          join_date: string
          last_name: string
          name: string
          nric: string
          payment_type: string
          phone: string
          position: string
          qualifications: Json
          residency_status: string
          resign_date: string
          security_pin: string
          type: string
        }[]
      }
      get_grading_medical_moves: {
        Args: Record<PropertyKey, never>
        Returns: {
          awaiting: boolean
          from_date: string
          registration_id: string
          submission_id: string
          to_date: string
        }[]
      }
      get_guards_collection_signature: {
        Args: { p_id: string; p_password?: string }
        Returns: string
      }
      get_guards_products_for_branch_admin: {
        Args: { p_branch_id: string; p_password?: string }
        Returns: {
          allowed_belt_levels: string[]
          default_price: number
          description: string
          is_available: boolean
          item_key: string
          item_type: string
          max_age: number
          min_age: number
          name: string
          price_override: number
          product_id: string
        }[]
      }
      get_invoice_package_products: {
        Args: { p_branch_id?: string }
        Returns: Json
      }
      get_invoice_pending_requests: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      get_limited_edition_options: {
        Args: { p_product_ids: string[] }
        Returns: {
          designs: string[]
          name: string
          product_id: string
          sizes: string[]
        }[]
      }
      get_linked_students_for_auth: {
        Args: { p_email: string }
        Returns: {
          current_belt: string
          student_email: string
          student_id: string
          student_name: string
          student_number: string
        }[]
      }
      get_page_access_for_auth: {
        Args: { p_employee_id: string }
        Returns: {
          apply_leave: boolean
          cctv_monitoring: boolean
          my_attendance: boolean
          payslips: boolean
          profile: boolean
          slot_booking_employee: boolean
          social_media: boolean
          submit_claim: boolean
        }[]
      }
      get_pending_grading_submission_meta: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          reference_number: string
        }[]
      }
      get_perth_competition_entries: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_perth_event_availability: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_perth_event_clubs: {
        Args: Record<PropertyKey, never>
        Returns: {
          club: string
        }[]
      }
      get_perth_event_log: {
        Args: { p_password: string }
        Returns: {
          age_division: string | null
          client_ref: string | null
          club: string
          comp_events: string[]
          created_at: string
          date_of_birth: string
          email: string
          first_name: string
          gender: string
          grade: string
          id: string
          is_gaonhae_student: boolean
          is_unpaid: boolean
          last_name: string
          phone: string
          proof_scan_amount: number | null
          proof_scan_details: Json | null
          proof_scan_status: string | null
          proof_url: string | null
          seminars: string[]
          signature_data_url: string | null
          status: string
          student_id: string | null
          total_amount: number
          unit_price: number
        }[]
        SetofOptions: {
          from: "*"
          to: "perth_event_registrations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_public_accessory_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          created_at: string
          display_name: string
          first_name: string
          id: string
          items: Json
          last_name: string
          matched_invoice_id: string
          matched_student_id: string
          payment_method: string
          proof_url: string
          reference_number: string
          status: string
        }[]
      }
      get_public_accessory_products: {
        Args: { p_branch_id: string }
        Returns: {
          base_price: number
          branch_price: number
          product_id: string
          product_name: string
        }[]
      }
      get_public_branch_holidays: {
        Args: {
          p_from: string
          p_session_id: string
          p_student_id: string
          p_to: string
        }
        Returns: {
          holiday_date: string
          name: string
        }[]
      }
      get_public_branch_timetable_slots: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: {
          class_type: string
          end_time: string
          id: string
          max_capacity: number
          specific_dates: string[]
          start_time: string
          weekday: number
        }[]
      }
      get_public_branches: {
        Args: Record<PropertyKey, never>
        Returns: {
          country: string
          id: string
          name: string
        }[]
      }
      get_public_chat_invoices: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      get_public_chat_latest_fee_preference: {
        Args: {
          p_branch_id: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          payment_plan: string
          product_id: string
          product_name: string
        }[]
      }
      get_public_chat_products: {
        Args: { p_branch_id: string; p_category_id: string }
        Returns: {
          available_sizes: string[]
          available_variants: Json
          base_price: number
          branch_price: number
          product_id: string
          product_name: string
          requires_size: boolean
        }[]
      }
      get_public_chat_products_for_student: {
        Args: {
          p_branch_id: string
          p_category_id: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          available_sizes: string[]
          available_variants: Json
          base_price: number
          branch_price: number
          is_term_based: boolean
          metadata: Json
          product_id: string
          product_name: string
          requires_size: boolean
        }[]
      }
      get_public_chat_student_credit: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: number
      }
      get_public_chat_student_personal_info: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      get_public_chat_terms_for_student: {
        Args: {
          p_branch_id: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          covered_until: string
          end_date: string
          is_paid: boolean
          paid_weeks: number
          remaining_weeks: number
          start_date: string
          term_id: string
          term_name: string
          total_weeks: number
        }[]
      }
      get_public_class_products: {
        Args: { p_branch_id: string }
        Returns: {
          base_price: number
          branch_price: number
          description: string
          product_id: string
          product_name: string
        }[]
      }
      get_public_competition_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          coaching_amount: number
          coaching_label: string
          coaching_required: boolean
          display_order: number
          extra_lines: Json
          gst_inclusive: boolean
          id: string
          indemnity_clause: string
          indemnity_template_name: string
          indemnity_template_url: string
          is_active: boolean
          name: string
          registration_deadline: string
          require_grading_card: boolean
          require_indemnity_form: boolean
          require_one_option: boolean
          require_passport: boolean
          require_photo: boolean
          tshirt_size_enabled: boolean
        }[]
      }
      get_public_competition_extra_line_presets: {
        Args: Record<PropertyKey, never>
        Returns: {
          default_amount: number
          display_order: number
          id: string
          is_active: boolean
          name: string
          requires_weight: boolean
        }[]
      }
      get_public_competition_list: {
        Args: { p_branch_id?: string }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          category_count: number
          category_names: string[]
          certificate_url: string
          coaching_paid: boolean
          competition_at: string
          court: string
          created_at: string
          current_belt: string
          date_of_birth: string
          event_id: string
          event_name: string
          extra_categories: string[]
          gender: string
          grading_card_urls: string[]
          indemnity_form_url: string
          invoice_number: string
          invoice_status: string
          matched_invoice_id: string
          matched_student_id: string
          paid_status: string
          passport_url: string
          photo_url: string
          poomsae_1: string
          poomsae_2: string
          proof_url: string
          reference_number: string
          registered: boolean
          reporting_at: string
          require_grading_card: boolean
          signature_url: string
          status: string
          student_name: string
          submission_id: string
        }[]
      }
      get_public_competition_pricing_events: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      get_public_competition_products: {
        Args: Record<PropertyKey, never>
        Returns: {
          base_price: number
          id: string
          kind: string
          name: string
          tax_rate: number
        }[]
      }
      get_public_grading_dates: {
        Args: Record<PropertyKey, never>
        Returns: {
          entries: number
          grading_date: string
        }[]
      }
      get_public_grading_list: {
        Args: { p_branch_id?: string; p_from?: string; p_to?: string }
        Returns: {
          amount: number
          balance_due: number
          branch_country: string
          branch_id: string
          branch_name: string
          certificate_name: string
          current_belt: string
          duplicate_of: string
          end_time: string
          first_name: string
          grading_date: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          last_name: string
          location: string
          paid_status: string
          payment_pending: boolean
          proof_url: string
          registration_id: string
          remark: string
          result: string
          scorecard: Json
          slot_id: string
          slot_title: string
          source: string
          start_time: string
          student_current_belt: string
          student_id: string
          student_name: string
          submission_id: string
          target_belt: string
        }[]
      }
      get_public_grading_products: {
        Args: {
          p_branch_id: string
          p_current_belts: string[]
          p_target_belts?: string[]
        }
        Returns: {
          base_price: number
          branch_price: number
          current_belt: string
          product_id: string
          product_name: string
        }[]
      }
      get_public_grading_slots:
        | {
            Args: { p_branch_id: string; p_product_ids: string[] }
            Returns: {
              branch_address: string
              branch_id: string
              branch_name: string
              end_time: string
              grading_date: string
              id: string
              location: string
              start_time: string
            }[]
          }
        | {
            Args: {
              p_branch_id: string
              p_dob?: string
              p_product_ids: string[]
            }
            Returns: {
              branch_address: string
              branch_id: string
              branch_name: string
              end_time: string
              grading_date: string
              id: string
              location: string
              start_time: string
              title: string
            }[]
          }
        | {
            Args: {
              p_branch_id: string
              p_current_belt?: string
              p_dob?: string
              p_product_ids: string[]
            }
            Returns: {
              branch_address: string
              branch_id: string
              branch_name: string
              end_time: string
              grading_date: string
              id: string
              location: string
              stage_product_branch_price: number
              stage_product_id: string
              stage_product_name: string
              start_time: string
              title: string
            }[]
          }
      get_public_grading_slots_by_date: {
        Args: { p_date: string }
        Returns: {
          branch_id: string
          branch_name: string
          end_time: string
          grading_date: string
          id: string
          start_time: string
          title: string
        }[]
      }
      get_public_guards_products: {
        Args: { p_branch_id: string }
        Returns: {
          available_sizes: string[]
          category_name: string
          description: string
          item_key: string
          item_type: string
          name: string
          price: number
          product_id: string
          requires_color: boolean
          requires_size: boolean
        }[]
      }
      get_public_guards_purchase_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          branch_id: string
          branch_name: string
          collected: boolean
          collected_at: string
          collected_by: string
          collected_items: Json
          collected_signature_url: string
          created_at: string
          current_belt: string
          date_of_birth: string
          email: string
          first_name: string
          gender: string
          gst_amount: number
          has_signature: boolean
          id: string
          invoice_balance: number
          invoice_id: string
          invoice_number: string
          invoice_paid: number
          invoice_payment_pending: boolean
          invoice_status: string
          invoice_total: number
          items: Json
          last_name: string
          matched_student_id: string
          notes: string
          payment_method: string
          phone: string
          proof_url: string
          reference_number: string
          sale_status: string
          subtotal: number
          total: number
          updated_at: string
          variant_selections: Json
        }[]
      }
      get_public_invoice_detail: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      get_public_invoice_full: { Args: { p_invoice_id: string }; Returns: Json }
      get_public_limited_editions: {
        Args: { p_branch_id: string }
        Returns: {
          description: string
          designs: string[]
          id: string
          image_urls: string[]
          name: string
          price: number
          product_id: string
          remaining: number
          sizes: string[]
        }[]
      }
      get_public_notices: {
        Args: { p_branch_id: string }
        Returns: {
          attachment_name: string
          attachment_url: string
          content: string
          created_at: string
          id: string
          image_url: string
          link: string
          payment_amount: number
          payment_product_id: string
          payment_variant: string
          product_name: string
          subject: string
        }[]
      }
      get_public_payment_options: {
        Args: { p_branch_id: string; p_current_belt: string }
        Returns: {
          bank_transfer_info: string
          branch_country: string
          paynow_qr_url: string
          product_id: string
          product_name: string
          product_price: number
          slot_date: string
          slot_end: string
          slot_id: string
          slot_location: string
          slot_start: string
        }[]
      }
      get_public_pending_student_approvals: {
        Args: { p_branch_id?: string }
        Returns: {
          branch_id: string
          branch_name: string
          current_values: Json
          details: Json
          display_name: string
          id: string
          kind: string
          student_id: string
          submitted_at: string
        }[]
      }
      get_public_school_fees_invoice: {
        Args: { p_submission_id: string }
        Returns: Json
      }
      get_public_school_fees_list: {
        Args: { p_branch_id?: string; p_status?: string }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          category: string
          contact_dob: string
          contact_email: string
          contact_name: string
          created_at: string
          extra_proofs: Json
          id: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          items: Json
          origin: string
          overpayment_request_status: string
          paid_total: number
          payment_id: string
          payment_method: string
          payment_number: string
          payment_verification_status: string
          proof_url: string
          reference_number: string
          scan_amount: number
          source: string
          status: string
          student_id: string
          student_name: string
        }[]
      }
      get_public_seminar_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          belts: string[]
          branch_ids: string[]
          display_order: number
          id: string
          indemnity_clause: string
          indemnity_template_name: string
          indemnity_template_url: string
          is_active: boolean
          min_packages: number
          multi_package_discount: boolean
          name: string
          packages: Json
          require_grading_card: boolean
          require_passport: boolean
          require_photo: boolean
        }[]
      }
      get_public_seminar_list: {
        Args: { p_branch_id?: string; p_event_id?: string; p_status?: string }
        Returns: {
          amount: number
          branch_id: string
          branch_name: string
          collected: boolean
          collected_at: string
          created_at: string
          current_belt: string
          date_of_birth: string
          discount_amount: number
          email: string
          event_id: string
          event_name: string
          first_name: string
          gender: string
          grading_card_urls: string[]
          indemnity_form_url: string
          invoice_number: string
          invoice_status: string
          last_name: string
          matched_invoice_id: string
          matched_student_id: string
          package_code: string
          package_label: string
          paid_status: string
          passport_url: string
          photo_url: string
          proof_url: string
          reference_number: string
          session_dates: string[]
          signature_url: string
          status: string
          student_name: string
          submission_id: string
        }[]
      }
      get_public_sibling_discount: {
        Args: { p_student_id: string }
        Returns: number
      }
      get_public_student_contacts: {
        Args: { p_student_id: string }
        Returns: {
          alt_emails: string[]
          alt_phones: string[]
          email: string
          phone: string
        }[]
      }
      get_public_student_counts_by_month: {
        Args: { p_year: number }
        Returns: {
          branch_name: string
          month: number
          student_count: number
        }[]
      }
      get_public_student_directory: {
        Args: { p_branch_id?: string; p_search?: string; p_status?: string }
        Returns: {
          branch_id: string
          branch_name: string
          certificate_name: string
          class_group: string
          class_type: string
          credit_balance: number
          current_belt: string
          date_of_birth: string
          display_name: string
          email: string
          enrolled_weekdays: string[]
          first_name: string
          grading: Json
          id: string
          invoice_balance: number
          invoice_status: string
          invoice_total: number
          is_employee: boolean
          last_name: string
          name: string
          phone: string
          status: string
          student_number: string
          term_id: string
          term_name: string
          tier_name: string
        }[]
      }
      get_public_student_invoiced_terms: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: {
          end_date: string
          is_current: boolean
          is_unlimited: boolean
          sessions_remaining: number
          sessions_total: number
          start_date: string
          term_id: string
          term_name: string
        }[]
      }
      get_public_student_profile: {
        Args: { p_student_id: string }
        Returns: Json
      }
      get_public_student_term_bookings: {
        Args: { p_session_id: string; p_student_id: string; p_term_id?: string }
        Returns: {
          attendance_status: string
          class_type: string
          end_time: string
          id: string
          scheduled_date: string
          start_time: string
          status: string
          timetable_id: string
        }[]
      }
      get_public_student_term_context:
        | {
            Args: { p_session_id: string; p_student_id: string }
            Returns: {
              active_scheduled_count: number
              age: number
              attended_this_month: number
              branch_id: string
              class_type: string
              class_type_scopes: string[]
              country: string
              current_belt: string
              end_date: string
              enrollment_id: string
              is_unlimited: boolean
              missed_this_month: number
              sessions_remaining: number
              sessions_total: number
              start_date: string
              term_id: string
              term_name: string
              unbooked_count: number
            }[]
          }
        | {
            Args: {
              p_session_id: string
              p_student_id: string
              p_term_id: string
            }
            Returns: {
              active_scheduled_count: number
              age: number
              attended_this_month: number
              branch_id: string
              class_type: string
              class_type_scopes: string[]
              country: string
              current_belt: string
              end_date: string
              enrollment_id: string
              is_unlimited: boolean
              missed_this_month: number
              sessions_remaining: number
              sessions_total: number
              start_date: string
              term_id: string
              term_name: string
              unbooked_count: number
            }[]
          }
      get_public_submission_flags: {
        Args: { p_source?: string }
        Returns: {
          delete_request_status: string
          duplicate_of_reference: string
          record_id: string
          source: string
        }[]
      }
      get_public_term_slot_capacities: {
        Args: {
          p_session_id: string
          p_student_id: string
          p_term_id?: string
          p_timetable_ids: string[]
        }
        Returns: {
          booked_count: number
          scheduled_date: string
          timetable_id: string
        }[]
      }
      get_public_terms_for_branch: {
        Args: { p_branch_id: string }
        Returns: {
          end_date: string
          start_date: string
          term_id: string
          term_name: string
        }[]
      }
      get_school_fee_payment_dates: {
        Args: { p_ids: string[] }
        Returns: {
          id: string
          paid_at: string
        }[]
      }
      get_staff_grading_slots_by_date: {
        Args: { p_date: string }
        Returns: {
          branch_id: string
          branch_name: string
          end_time: string
          grading_date: string
          id: string
          is_hidden: boolean
          slot_kind: string
          start_time: string
          title: string
        }[]
      }
      get_student_available_credit: {
        Args: { p_student_id: string }
        Returns: number
      }
      get_student_by_auth_id_for_auth: {
        Args: { p_auth_user_id: string; p_email?: string }
        Returns: {
          student_email: string
          student_id: string
          student_name: string
        }[]
      }
      get_student_completed_grading_stages: {
        Args: { p_student_id: string }
        Returns: {
          stage_number: number
        }[]
      }
      get_student_fee_plan_for_term: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: string
      }
      get_studio_rental_agreement: {
        Args: { p_id: string }
        Returns: {
          agreement_text: string
          reference_number: string
          renter_name: string
          signature_data: string
          signed_at: string
        }[]
      }
      get_studio_rental_agreement_template: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_studio_rental_list: {
        Args: { p_branch_id?: string }
        Returns: {
          branch_id: string
          branch_name: string
          contact_number: string
          created_at: string
          deposit_amount: number
          email: string
          gst_amount: number
          id: string
          id_document_url: string
          invoice_id: string
          invoice_number: string
          invoice_status: string
          is_commercial: boolean
          liability_cert_url: string
          nric_uen: string
          payment_method: string
          proof_url: string
          reference_number: string
          rental_amount: number
          renter_name: string
          review_note: string
          reviewed_at: string
          reviewed_by: string
          sessions: Json
          signed_at: string
          status: string
          total_amount: number
          total_hours: number
        }[]
      }
      get_studio_rental_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          branch_id: string
          branch_name: string
          country: string
          deposit_amount: number
          discounted_rate: number
          enabled: boolean
          hourly_rate: number
          monthly_threshold_hours: number
        }[]
      }
      get_submission_deletion_request_context: {
        Args: { p_ids: string[] }
        Returns: {
          branch_name: string
          details: Json
          invoice_balance: number
          invoice_id: string
          invoice_number: string
          invoice_paid: number
          invoice_status: string
          invoice_total: number
          request_id: string
          student_id: string
        }[]
      }
      get_submission_edit_request_context: {
        Args: { p_ids: string[] }
        Returns: {
          branch_name: string
          cur_amount: number
          cur_email: string
          cur_payment_method: string
          cur_phone: string
          details: Json
          invoice_balance: number
          invoice_id: string
          invoice_number: string
          invoice_paid: number
          invoice_status: string
          invoice_total: number
          payment_count: number
          request_id: string
          student_id: string
        }[]
      }
      get_submission_match_event_detail: {
        Args: { p_event_id: string }
        Returns: Json
      }
      get_term_unit_prices: {
        Args: { p_branch_id: string }
        Returns: {
          product_id: string
          term_id: string
          unit_price: number
        }[]
      }
      gst_rate_for_branch: { Args: { p_branch_id: string }; Returns: number }
      has_admin_access: { Args: { permission_type: string }; Returns: boolean }
      has_branch_access: { Args: { p_branch_id?: string }; Returns: boolean }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      has_sales_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_sales_module_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      hello_add_membership: {
        Args: { p_session_id: string; p_student_id: string; p_tier: string }
        Returns: Json
      }
      hello_add_membership_to_invoice: {
        Args: {
          p_invoice_id: string
          p_session_id: string
          p_student_id: string
          p_tier: string
        }
        Returns: Json
      }
      hello_apply_prepay_discount: {
        Args: {
          p_invoice_ids: string[]
          p_session_id: string
          p_student_id: string
        }
        Returns: number
      }
      hello_grading_eligibility: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      hello_mark_progress_card_viewed: {
        Args: { p_card_id: string; p_session_id: string; p_student_id: string }
        Returns: undefined
      }
      hello_membership_offer: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      hello_membership_status: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      hello_paid_pending_foundation: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: string[]
      }
      hello_progress_cards: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      hello_revert_prepay_discount: {
        Args: {
          p_invoice_ids: string[]
          p_session_id: string
          p_student_id: string
        }
        Returns: undefined
      }
      hello_student_grading_records: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      hello_submit_lesson_request: {
        Args: {
          p_bookings: Json
          p_cancellations?: Json
          p_notes?: string
          p_session_id: string
          p_student_id: string
        }
        Returns: Json
      }
      hello_submit_membership_payment: {
        Args: {
          p_client_ref: string
          p_expected_total: number
          p_invoice_ids: string[]
          p_payment_method: string
          p_proof_url: string
          p_session_id: string
          p_student_id: string
          p_target_invoice_id: string
          p_tier: string
        }
        Returns: {
          cash_amount: number
          credit_used: number
          invoice_ids: string[]
          invoice_numbers: string[]
          payment_count: number
          total_amount: number
        }[]
      }
      invoice_deletion_paid_amount: {
        Args: { p_id: string; p_password?: string }
        Returns: number
      }
      invoice_fully_refunded: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      is_blocked_public_email: { Args: { p_email: string }; Returns: boolean }
      is_partner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_student: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_superadmin: { Args: { user_email: string }; Returns: boolean }
      is_valid_belt_level: { Args: { belt_value: string }; Returns: boolean }
      is_valid_belt_level_array: {
        Args: { belt_values: string[] }
        Returns: boolean
      }
      leave_bulk_add: {
        Args: {
          p_days?: Json
          p_dry_run?: boolean
          p_employees: string[]
          p_end: string
          p_reason?: string
          p_start: string
          p_type: string
        }
        Returns: Json
      }
      list_external_invoice_products: {
        Args: { p_branch_id: string; p_password: string }
        Returns: {
          available_sizes: string[]
          available_variants: Json
          base_price: number
          branch_price: number
          category: string
          id: string
          is_active: boolean
          is_physical: boolean
          name: string
          stock_on_hand: number
          variant_stock: Json
        }[]
      }
      list_external_invoice_products_with_tax: {
        Args: { p_branch_id: string; p_password: string }
        Returns: Json
      }
      list_external_invoices: {
        Args: { p_branch_id?: string; p_password: string }
        Returns: {
          amount_paid: number
          balance_due: number
          branch_id: string
          branch_name: string
          cancel_requested: boolean
          customer_category: string
          customer_email: string
          customer_name: string
          customer_phone: string
          customer_reference: string
          deposit_refunded_on: string
          has_deposit: boolean
          id: string
          invoice_number: string
          issue_date: string
          items: string
          pending_payment: boolean
          proof_url: string
          status: string
          total_amount: number
        }[]
      }
      list_pending_student_merge_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          drop_ids: string[]
          id: string
          keep_id: string
          merge_result: Json | null
          rejection_reason: string | null
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "student_merge_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      log_booking_attempt: {
        Args: {
          p_attempt_result: string
          p_booking_date: string
          p_branch_id: string
          p_employee_id: string
          p_employee_name: string
          p_error_details?: Json
        }
        Returns: undefined
      }
      log_booking_failure: {
        Args: {
          booking_date: string
          branch_id: string
          employee_email: string
          employee_name: string
          failure_reason: string
          system_details?: Json
        }
        Returns: undefined
      }
      log_discount_override: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_password: string
          p_product_name: string
          p_reason: string
          p_student_id: string
          p_term_id: string
        }
        Returns: undefined
      }
      log_security_event: {
        Args: {
          p_action: string
          p_details?: Json
          p_ip_address?: string
          p_user_agent?: string
          p_user_email: string
        }
        Returns: undefined
      }
      login_email_exists: { Args: { p_email: string }; Returns: boolean }
      mark_claims_paid_for_payroll: {
        Args: { _employee_ids: string[]; _month: string }
        Returns: number
      }
      mark_public_chat_callback_email_sent: {
        Args: { p_id: string }
        Returns: undefined
      }
      match_student_by_identity: {
        Args: {
          p_branch_id: string
          p_dob: string
          p_email?: string
          p_first_name: string
          p_gender?: string
          p_last_name: string
          p_phone?: string
        }
        Returns: {
          current_belt: string
          first_name: string
          gender: string
          id: string
          last_name: string
          status: string
        }[]
      }
      membership_price: {
        Args: { p_branch_id: string; p_tier: string }
        Returns: number
      }
      merge_students: {
        Args: { p_drop_ids: string[]; p_keep_id: string }
        Returns: Json
      }
      notifications_list: { Args: { p_password?: string }; Returns: Json }
      notifications_mark_seen: {
        Args: { p_kind: string; p_password?: string; p_ref_id: string }
        Returns: undefined
      }
      notifications_mark_seen_many: {
        Args: { p_kind: string; p_password?: string; p_ref_ids: string[] }
        Returns: number
      }
      partner_create_approved_claim: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_description: string
          p_receipt_url: string
          p_submitted_date: string
          p_type: string
        }
        Returns: number
      }
      pay_public_chat_invoice: {
        Args: {
          p_client_ref: string
          p_expected_total?: number
          p_invoice_ids: string[]
          p_payment_method: string
          p_proof_url: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          cash_amount: number
          credit_used: number
          payment_count: number
          total_amount: number
        }[]
      }
      payroll_add_casual_leave: {
        Args: {
          p_employee: string
          p_end: string
          p_hours_per_day: number
          p_reason: string
          p_start: string
          p_type: string
        }
        Returns: number
      }
      payroll_add_leave: {
        Args: {
          p_days?: number[]
          p_employee: string
          p_end: string
          p_reason: string
          p_start: string
          p_type: string
        }
        Returns: number
      }
      payroll_allowance_items: {
        Args: { p_employees: string[]; p_period: string }
        Returns: Json
      }
      payroll_cancel_encashment: { Args: { p_id: string }; Returns: undefined }
      payroll_confirm_run: {
        Args: { p_fingerprint: string; p_rows: Json; p_run_id: string }
        Returns: undefined
      }
      payroll_encash_leave: {
        Args: {
          p_agreed: boolean
          p_employee: string
          p_period: string
          p_quantity: number
          p_rate: number
          p_reason: string
        }
        Returns: string
      }
      payroll_holiday_recount_apply: {
        Args: { p_fingerprint: string }
        Returns: Json
      }
      payroll_holiday_recount_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      payroll_open_run: {
        Args: { p_kind?: string; p_period: string }
        Returns: string
      }
      payroll_payslip_records: {
        Args: { p_employee?: string; p_page?: number; p_year: number }
        Returns: Json
      }
      payroll_remove_casual_work: {
        Args: { p_booking_id: string; p_employee: string }
        Returns: undefined
      }
      payroll_replace_month_allowances: {
        Args: { p_employee: string; p_items: Json; p_period: string }
        Returns: undefined
      }
      payroll_run_action: {
        Args: {
          p_action: string
          p_date: string
          p_employee: string
          p_reference: string
          p_run_id: string
        }
        Returns: undefined
      }
      payroll_run_bundle: { Args: { p_run_id: string }; Returns: Json }
      payroll_save_allowance: {
        Args: {
          p_action?: string
          p_amount: number
          p_employee: string
          p_name: string
          p_period: string
          p_scope: string
        }
        Returns: undefined
      }
      payroll_save_casual_pay: {
        Args: { p_employee: string; p_start: string; p_values: Json }
        Returns: undefined
      }
      payroll_save_casual_work: {
        Args: {
          p_booking_id?: string
          p_branch: string
          p_check_in: string
          p_check_out: string
          p_date: string
          p_employee: string
        }
        Returns: Json
      }
      payroll_save_casual_work_batch: {
        Args: { p_changes: Json; p_employee: string }
        Returns: Json
      }
      payroll_save_cpf_year: {
        Args: {
          p_annual_ow: number
          p_employee: string
          p_prior_aw: number
          p_year: number
        }
        Returns: undefined
      }
      payroll_save_review: {
        Args: { p_employee: string; p_fingerprint?: string; p_run_id: string }
        Returns: Json
      }
      payroll_save_settings: {
        Args: {
          p_days: number[]
          p_employee: string
          p_leave_complete: boolean
          p_period: string
          p_recovery_reviewed: boolean
          p_salary?: number
        }
        Returns: undefined
      }
      payroll_saved_month: { Args: { p_period: string }; Returns: Json }
      payroll_saved_year: { Args: { p_year: number }; Returns: Json }
      payroll_set_resignation: {
        Args: { p_date: string; p_employee: string }
        Returns: undefined
      }
      payroll_unlock_run: {
        Args: { p_employees: Json; p_reason: string; p_run: string }
        Returns: undefined
      }
      payroll_update_monthly_salary: {
        Args: { p_employee: string; p_salary: number; p_start: string }
        Returns: undefined
      }
      process_leave_encashment: {
        Args: { p_employee_id: string; p_processed_by?: string; p_year: number }
        Returns: string
      }
      public_chat_push_status: {
        Args: {
          p_branch_id: string
          p_endpoint: string
          p_session_id: string
          p_student_id: string
        }
        Returns: boolean
      }
      public_collect_guards_items: {
        Args: {
          p_by: string
          p_collected: boolean
          p_collected_at?: string
          p_id: string
          p_item_keys?: string[]
          p_password?: string
          p_signature_url?: string
        }
        Returns: Json
      }
      public_find_duplicate_students: {
        Args: { p_criteria?: Json }
        Returns: {
          attendance_count: number
          branch_id: string
          current_belt: string
          date_of_birth: string
          detail: string
          email: string
          enrollments_count: number
          first_name: string
          grading_count: number
          group_key: string
          invoices_count: number
          last_activity_at: string
          last_name: string
          match_reason: string
          phone: string
          status: string
          student_id: string
          student_number: string
        }[]
      }
      public_request_student_merge: {
        Args: {
          p_actor?: string
          p_drop_ids: string[]
          p_keep_id: string
          p_snapshot?: Json
        }
        Returns: string
      }
      public_set_guards_collected: {
        Args: {
          p_by: string
          p_collected: boolean
          p_collected_at?: string
          p_id: string
          p_signature_url?: string
        }
        Returns: Json
      }
      public_set_guards_invoice_variant: {
        Args: {
          p_color?: string
          p_id: string
          p_item_id: string
          p_size: string
        }
        Returns: undefined
      }
      public_set_guards_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      public_set_guards_variant_selections: {
        Args: { p_id: string; p_selections: Json }
        Returns: undefined
      }
      quote_studio_rental: {
        Args: {
          p_branch_id: string
          p_email: string
          p_nric: string
          p_sessions: Json
        }
        Returns: Json
      }
      recalc_invoice_from_payments: {
        Args: { p_invoice_id: string }
        Returns: undefined
      }
      reconcile_bank_transaction: {
        Args: { p_link_only?: boolean; p_txn_id: string }
        Returns: string
      }
      reconcile_open_bank_transactions: {
        Args: { p_link_only?: boolean; p_since: string }
        Returns: Json
      }
      record_external_invoice_payment: {
        Args: {
          p_amount: number
          p_invoice_id: string
          p_method: string
          p_password: string
          p_proof_url: string
          p_reference: string
        }
        Returns: undefined
      }
      record_perth_proof_scan: {
        Args: {
          p_amount: number
          p_client_ref: string
          p_details: Json
          p_id: string
          p_status: string
        }
        Returns: undefined
      }
      record_proof_scan: {
        Args: {
          p_amount?: number
          p_details?: Json
          p_id: string
          p_source: string
          p_status: string
        }
        Returns: undefined
      }
      record_proof_scan_by_session: {
        Args: {
          p_amount?: number
          p_details?: Json
          p_session_id: string
          p_status: string
        }
        Returns: undefined
      }
      record_proof_scan_for_invoice: {
        Args: {
          p_amount: number
          p_details: Json
          p_invoice_id: string
          p_session_id: string
          p_status: string
        }
        Returns: undefined
      }
      reject_public_student_registration: {
        Args: { p_actor?: string; p_id: string; p_reason?: string }
        Returns: undefined
      }
      reject_public_student_update_request: {
        Args: { p_actor?: string; p_id: string; p_reason?: string }
        Returns: undefined
      }
      reject_student_merge_request: {
        Args: { p_actor: string; p_reason?: string; p_request_id: string }
        Returns: undefined
      }
      reject_submission_deletion_request: {
        Args: { p_id: string; p_note?: string }
        Returns: undefined
      }
      reject_submission_edit_request: {
        Args: { p_id: string; p_note?: string }
        Returns: undefined
      }
      release_credit_hold: {
        Args: { p_actor?: string; p_invoice_id: string }
        Returns: undefined
      }
      remember_guards_purchase_email: {
        Args: { p_purchase_id: string }
        Returns: undefined
      }
      request_overpayment_credit: {
        Args: {
          p_actor: string
          p_amount: number
          p_id: string
          p_reason: string
          p_source: string
        }
        Returns: undefined
      }
      reserve_invoice_payment_reference: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      reserve_payment_reference: {
        Args: { p_branch_id: string; p_client_ref: string }
        Returns: Json
      }
      resolve_public_amount: {
        Args: {
          p_amount: number
          p_amount_net?: number
          p_branch_id: string
          p_gst_amount?: number
          p_price_hint?: number
        }
        Returns: {
          net: number
          tax: number
          total: number
        }[]
      }
      review_overpayment_credit: {
        Args: {
          p_approve: boolean
          p_reason?: string
          p_request_id: string
          p_reviewer: string
        }
        Returns: undefined
      }
      set_public_chat_session_match: {
        Args: {
          p_matched_student_id: string
          p_outcome?: string
          p_session_id: string
        }
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sibling_discount_used: {
        Args: { p_student_id: string; p_term_id: string }
        Returns: boolean
      }
      sms_current_email: { Args: Record<PropertyKey, never>; Returns: string }
      sms_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      sms_is_superadmin: { Args: Record<PropertyKey, never>; Returns: boolean }
      student_term_coverage: {
        Args: { p_student_id: string }
        Returns: {
          fully_paid: boolean
          grading_eligible: boolean
          paid_weeks: number
          remaining_weeks: number
          term_id: string
        }[]
      }
      submit_access_invoice_deletion_request: {
        Args: {
          p_actor?: string
          p_invoice_id: string
          p_password?: string
          p_reason: string
          p_refund?: boolean
        }
        Returns: string
      }
      submit_access_invoice_edit_request: {
        Args: { p_actor?: string; p_invoice_id: string; p_note: string }
        Returns: string
      }
      submit_competition_payment: {
        Args: { _row: Json }
        Returns: {
          id: string
          reference_number: string
        }[]
      }
      submit_grading_payments: {
        Args: { _rows: Json }
        Returns: {
          id: string
          reference_number: string
        }[]
      }
      submit_guards_purchase: {
        Args: { _row: Json }
        Returns: {
          id: string
          reference_number: string
        }[]
      }
      submit_perth_event_registration: { Args: { p: Json }; Returns: Json }
      submit_public_chat_invoice: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_category: string
          p_client_ref?: string
          p_items: Json
          p_payment_method: string
          p_proof_url: string
          p_session_id: string
          p_student_id: string
        }
        Returns: {
          invoice_id: string
          invoice_number: string
          payment_number: string
        }[]
      }
      submit_public_refund_request: {
        Args: {
          p_invoice_id: string
          p_item_ids: string[]
          p_quantities?: Json
          p_reason: string
          p_requested_by?: string
        }
        Returns: string
      }
      submit_public_school_fees: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_date_of_birth: string
          p_email: string
          p_first_name: string
          p_last_name: string
          p_payment_method: string
          p_product_id: string
          p_proof_url: string
          p_term_id: string
        }
        Returns: {
          id: string
          reference_number: string
        }[]
      }
      submit_seminar_payment: {
        Args: { _row: Json }
        Returns: {
          id: string
          reference_number: string
        }[]
      }
      submit_studio_rental: {
        Args: {
          p_agreement_text: string
          p_branch_id: string
          p_client_ref: string
          p_contact: string
          p_email: string
          p_id_document_url?: string
          p_is_commercial?: boolean
          p_liability_cert_url?: string
          p_nric: string
          p_payment_method: string
          p_proof_url: string
          p_renter_name: string
          p_sessions: Json
          p_signature: string
        }
        Returns: Json
      }
      submit_submission_deletion_request: {
        Args: {
          p_amount?: number
          p_invoice_id?: string
          p_reason?: string
          p_record_id: string
          p_reference_number?: string
          p_requested_by?: string
          p_source: string
          p_student_name?: string
        }
        Returns: string
      }
      submit_submission_edit_request: {
        Args: {
          p_amount?: number
          p_proposed_changes?: Json
          p_reason?: string
          p_record_id: string
          p_reference_number?: string
          p_requested_by?: string
          p_source: string
          p_student_name?: string
        }
        Returns: string
      }
      subscribe_public_chat_push: {
        Args: {
          p_auth: string
          p_branch_id: string
          p_endpoint: string
          p_p256dh: string
          p_session_id: string
          p_student_id: string
          p_user_agent?: string
        }
        Returns: boolean
      }
      superadmin_delete_invoice: {
        Args: { p_invoice_id: string; p_refund?: boolean }
        Returns: number
      }
      superadmin_invoice_deletion_approve: {
        Args: { p_id: string; p_refund?: boolean }
        Returns: number
      }
      superadmin_pending_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      term_payment_statuses: {
        Args: { p_branch_id: string; p_term_id: string }
        Returns: {
          fully_paid: boolean
          grading_eligible: boolean
          paid_weeks: number
          remaining_weeks: number
          status: string
          student_id: string
        }[]
      }
      term_week_strip: {
        Args: {
          p_exclude_invoice?: string
          p_student_id: string
          p_term_id: string
        }
        Returns: {
          booked: boolean
          paid: boolean
          wend: string
          wk: number
          wstart: string
        }[]
      }
      unsubscribe_public_chat_push: {
        Args: {
          p_branch_id: string
          p_endpoint: string
          p_session_id: string
          p_student_id: string
        }
        Returns: boolean
      }
      update_chat_student_personal_info: {
        Args: {
          p_date_of_birth: string
          p_emails: string[]
          p_first_name: string
          p_last_name: string
          p_last_name_first: boolean
          p_phones: string[]
          p_session_id: string
          p_student_id: string
        }
        Returns: Json
      }
      update_public_pending_approval: {
        Args: { p_details: Json; p_id: string; p_kind: string }
        Returns: undefined
      }
      update_public_submission:
        | {
            Args: {
              p_amount?: number
              p_proof_url?: string
              p_record_id: string
              p_source: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_amount?: number
              p_email?: string
              p_phone?: string
              p_proof_url?: string
              p_record_id: string
              p_source: string
            }
            Returns: undefined
          }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
