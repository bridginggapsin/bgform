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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      form_answers: {
        Row: {
          answer_value: Json
          created_at: string
          id: string
          is_correct: boolean
          question_id: string
          response_id: string
        }
        Insert: {
          answer_value: Json
          created_at?: string
          id?: string
          is_correct?: boolean
          question_id: string
          response_id: string
        }
        Update: {
          answer_value?: Json
          created_at?: string
          id?: string
          is_correct?: boolean
          question_id?: string
          response_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_answers_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "form_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_answers_response_id_fkey"
            columns: ["response_id"]
            referencedRelation: "form_responses"
            referencedColumns: ["id"]
          }
        ]
      }
      form_questions: {
        Row: {
          created_at: string
          form_id: string
          help_text: string | null
          id: string
          is_required: boolean
          order_index: number
          question_text: string
          question_type: Database["public"]["Enums"]["question_kind"]
          score: number
        }
        Insert: {
          created_at?: string
          form_id: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          order_index?: number
          question_text: string
          question_type: Database["public"]["Enums"]["question_kind"]
          score?: number
        }
        Update: {
          created_at?: string
          form_id?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          order_index?: number
          question_text?: string
          question_type?: Database["public"]["Enums"]["question_kind"]
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "form_questions_form_id_fkey"
            columns: ["form_id"]
            referencedRelation: "forms"
            referencedColumns: ["id"]
          }
        ]
      }
      form_responses: {
        Row: {
          assessment_description: string | null
          assessment_id: string | null
          assessment_label: string | null
          attempt_identifier_value: string | null
          attempt_source: Database["public"]["Enums"]["attempt_identifier"] | null
          device_info: Json | null
          form_id: string
          id: string
          max_score: number
          respondent_email: string | null
          respondent_name: string
          respondent_phone: string | null
          score: number
          submitted_at: string
        }
        Insert: {
          assessment_description?: string | null
          assessment_id?: string | null
          assessment_label?: string | null
          attempt_identifier_value?: string | null
          attempt_source?: Database["public"]["Enums"]["attempt_identifier"] | null
          device_info?: Json | null
          form_id: string
          id?: string
          max_score?: number
          respondent_email?: string | null
          respondent_name: string
          respondent_phone?: string | null
          score?: number
          submitted_at?: string
        }
        Update: {
          assessment_description?: string | null
          assessment_id?: string | null
          assessment_label?: string | null
          attempt_identifier_value?: string | null
          attempt_source?: Database["public"]["Enums"]["attempt_identifier"] | null
          device_info?: Json | null
          form_id?: string
          id?: string
          max_score?: number
          respondent_email?: string | null
          respondent_name?: string
          respondent_phone?: string | null
          score?: number
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_responses_form_id_fkey"
            columns: ["form_id"]
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_responses_assessment_id_fkey"
            columns: ["assessment_id"]
            referencedRelation: "form_assessments"
            referencedColumns: ["id"]
          }
        ]
      }
      form_assessments: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          form_id: string
          id: string
          label: string
          max_score: number
          min_score: number
          order_index: number
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          form_id: string
          id?: string
          label: string
          max_score: number
          min_score: number
          order_index?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          form_id?: string
          id?: string
          label?: string
          max_score?: number
          min_score?: number
          order_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "form_assessments_form_id_fkey"
            columns: ["form_id"]
            referencedRelation: "forms"
            referencedColumns: ["id"]
          }
        ]
      }
      question_options: {
        Row: {
          created_at: string
          id: string
          is_correct: boolean
          option_label: string
          option_value: string
          option_score: number
          order_index: number
          question_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_correct?: boolean
          option_label: string
          option_value: string
          option_score?: number
          order_index?: number
          question_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_correct?: boolean
          option_label?: string
          option_value?: string
          option_score?: number
          order_index?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "form_questions"
            referencedColumns: ["id"]
          }
        ]
      }
      forms: {
        Row: {
          attempt_identifier: Database["public"]["Enums"]["attempt_identifier"]
          attempt_limit: number | null
          created_at: string
          created_by: string | null
          description: string | null
          form_type: Database["public"]["Enums"]["form_kind"]
          id: string
          is_active: boolean
          max_score: number
          score_threshold_percent: number | null
          high_score_message: string | null
          low_score_message: string | null
          slug: string
          title: string
          updated_at: string
          thank_you_message: string | null
        }
        Insert: {
          attempt_identifier?: Database["public"]["Enums"]["attempt_identifier"]
          attempt_limit?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          form_type?: Database["public"]["Enums"]["form_kind"]
          id?: string
          is_active?: boolean
          max_score?: number
          score_threshold_percent?: number | null
          high_score_message?: string | null
          low_score_message?: string | null
          slug: string
          title: string
          updated_at?: string
          thank_you_message?: string | null
        }
        Update: {
          attempt_identifier?: Database["public"]["Enums"]["attempt_identifier"]
          attempt_limit?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          form_type?: Database["public"]["Enums"]["form_kind"]
          id?: string
          is_active?: boolean
          max_score?: number
          score_threshold_percent?: number | null
          high_score_message?: string | null
          low_score_message?: string | null
          slug?: string
          title?: string
          updated_at?: string
          thank_you_message?: string | null
        }
        Relationships: []
      }
      questions: {
        Row: {
          correct_answer: string
          created_at: string | null
          id: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          question: string
        }
        Insert: {
          correct_answer: string
          created_at?: string | null
          id?: string
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          question: string
        }
        Update: {
          correct_answer?: string
          created_at?: string | null
          id?: string
          option_a?: string
          option_b?: string
          option_c?: string
          option_d?: string
          question?: string
        }
        Relationships: []
      }
      results: {
        Row: {
          created_at: string | null
          id: string
          score: number
          total_questions: number
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          score: number
          total_questions: number
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          score?: number
          total_questions?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_attempt_limit: {
        Args: {
          p_form_id: string
          p_email: string | null
          p_phone: string | null
          p_identifier: Database["public"]["Enums"]["attempt_identifier"]
        }
        Returns: number
      }
    }
    Enums: {
      attempt_identifier: "email" | "phone" | "either"
      form_kind: "quiz" | "feedback" | "form"
      question_kind: "short_text" | "long_text" | "single_choice" | "multi_choice"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
