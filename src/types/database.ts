export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      conversation_user_state: {
        Row: {
          archived_at: string | null;
          cleared_at: string | null;
          conversation_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          cleared_at?: string | null;
          conversation_id: string;
          user_id: string;
        };
        Update: {
          archived_at?: string | null;
          cleared_at?: string | null;
          conversation_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'conversation_user_state_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'conversations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'conversation_user_state_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          id: string;
          last_message_at: string | null;
          user_a: string;
          user_b: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_message_at?: string | null;
          user_a: string;
          user_b: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_message_at?: string | null;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'conversations_user_a_fkey';
            columns: ['user_a'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'conversations_user_b_fkey';
            columns: ['user_b'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      entitlements: {
        Row: {
          expires_at: string | null;
          is_premium: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at?: string | null;
          is_premium?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          expires_at?: string | null;
          is_premium?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      likes: {
        Row: {
          created_at: string;
          likee_id: string;
          liker_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          likee_id: string;
          liker_id: string;
        };
        Update: {
          created_at?: string;
          likee_id?: string;
          liker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'likes_likee_id_fkey';
            columns: ['likee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'likes_liker_id_fkey';
            columns: ['liker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      matches: {
        Row: {
          created_at: string;
          id: string;
          user_a: string;
          user_b: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          user_a: string;
          user_b: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'matches_user_a_fkey';
            columns: ['user_a'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'matches_user_b_fkey';
            columns: ['user_b'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          album_expires_at: string | null;
          album_id: string | null;
          album_request_status: string | null;
          album_revoked_at: string | null;
          body: string | null;
          conversation_id: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          photo_path: string | null;
          read_at: string | null;
          sender_id: string;
          view_once: boolean;
          view_once_opened_at: string | null;
          voice_duration_ms: number | null;
          voice_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          album_expires_at?: string | null;
          album_id?: string | null;
          album_request_status?: string | null;
          album_revoked_at?: string | null;
          body?: string | null;
          conversation_id: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          photo_path?: string | null;
          read_at?: string | null;
          sender_id: string;
          view_once?: boolean;
          view_once_opened_at?: string | null;
          voice_duration_ms?: number | null;
          voice_path?: string | null;
        };
        Update: {
          album_expires_at?: string | null;
          album_id?: string | null;
          album_request_status?: string | null;
          album_revoked_at?: string | null;
          body?: string | null;
          conversation_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          photo_path?: string | null;
          read_at?: string | null;
          sender_id?: string;
          view_once?: boolean;
          view_once_opened_at?: string | null;
          voice_duration_ms?: number | null;
          voice_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'private_albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'conversations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      private_album_grants: {
        Row: {
          album_id: string;
          expires_at: string | null;
          granted_at: string;
          granted_to_user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          expires_at?: string | null;
          granted_at?: string;
          granted_to_user_id: string;
        };
        Update: {
          album_id?: string;
          expires_at?: string | null;
          granted_at?: string;
          granted_to_user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'private_album_grants_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'private_albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'private_album_grants_granted_to_user_id_fkey';
            columns: ['granted_to_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      private_album_photos: {
        Row: {
          album_id: string;
          created_at: string;
          id: string;
          position: number;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          created_at?: string;
          id?: string;
          position?: number;
          storage_path: string;
        };
        Update: {
          album_id?: string;
          created_at?: string;
          id?: string;
          position?: number;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'private_album_photos_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'private_albums';
            referencedColumns: ['id'];
          },
        ];
      };
      private_albums: {
        Row: {
          created_at: string;
          id: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          title: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'private_albums_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_attribute_options: {
        Row: {
          attribute: string;
          created_at: string;
          is_active: boolean;
          key: string;
          label_cs: string;
          label_sk: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attribute: string;
          created_at?: string;
          is_active?: boolean;
          key: string;
          label_cs: string;
          label_sk: string;
          sort_order: number;
          updated_at?: string;
        };
        Update: {
          attribute?: string;
          created_at?: string;
          is_active?: boolean;
          key?: string;
          label_cs?: string;
          label_sk?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      profile_passes: {
        Row: {
          created_at: string;
          expires_at: string;
          passed_user_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          passed_user_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          passed_user_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_passes_passed_user_id_fkey';
            columns: ['passed_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_passes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_photos: {
        Row: {
          created_at: string;
          id: string;
          position: number;
          storage_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          position?: number;
          storage_path: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          position?: number;
          storage_path?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_photos_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          bio: string | null;
          birth_date: string;
          created_at: string;
          display_name: string;
          email_notifications: boolean;
          height_cm: number | null;
          hide_distance: boolean;
          hide_online: boolean;
          id: string;
          is_incognito: boolean;
          is_verified: boolean;
          last_active_at: string;
          locale: string;
          looking_for: string[];
          orientation: string | null;
          penis_length_cm: number | null;
          preferred_language: string | null;
          prompts: NonNullable<Json>;
          role: string | null;
          show_albums: boolean;
          status_expires_at: string | null;
          status_preset: string | null;
          status_text: string | null;
          updated_at: string;
          verified_at: string | null;
          verified_photo_ids: string[] | null;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          birth_date: string;
          created_at?: string;
          display_name: string;
          email_notifications?: boolean;
          height_cm?: number | null;
          hide_distance?: boolean;
          hide_online?: boolean;
          id: string;
          is_incognito?: boolean;
          is_verified?: boolean;
          last_active_at?: string;
          locale?: string;
          looking_for?: string[];
          orientation?: string | null;
          penis_length_cm?: number | null;
          preferred_language?: string | null;
          prompts?: NonNullable<Json>;
          role?: string | null;
          show_albums?: boolean;
          status_expires_at?: string | null;
          status_preset?: string | null;
          status_text?: string | null;
          updated_at?: string;
          verified_at?: string | null;
          verified_photo_ids?: string[] | null;
          weight_kg?: number | null;
        };
        Update: {
          bio?: string | null;
          birth_date?: string;
          created_at?: string;
          display_name?: string;
          email_notifications?: boolean;
          height_cm?: number | null;
          hide_distance?: boolean;
          hide_online?: boolean;
          id?: string;
          is_incognito?: boolean;
          is_verified?: boolean;
          last_active_at?: string;
          locale?: string;
          looking_for?: string[];
          orientation?: string | null;
          penis_length_cm?: number | null;
          preferred_language?: string | null;
          prompts?: NonNullable<Json>;
          role?: string | null;
          show_albums?: boolean;
          status_expires_at?: string | null;
          status_preset?: string | null;
          status_text?: string | null;
          updated_at?: string;
          verified_at?: string | null;
          verified_photo_ids?: string[] | null;
          weight_kg?: number | null;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          admin_note: string | null;
          album_id: string | null;
          created_at: string;
          details: string | null;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_id: string;
          reporter_id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          status: Database['public']['Enums']['report_status'];
          story_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          album_id?: string | null;
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_id: string;
          reporter_id: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          story_id?: string | null;
        };
        Update: {
          admin_note?: string | null;
          album_id?: string | null;
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database['public']['Enums']['report_reason'];
          reported_id?: string;
          reporter_id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          story_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'private_albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reported_id_fkey';
            columns: ['reported_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_story_id_fkey';
            columns: ['story_id'];
            isOneToOne: false;
            referencedRelation: 'stories';
            referencedColumns: ['id'];
          },
        ];
      };
      stories: {
        Row: {
          caption: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          photo_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          caption?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          photo_path: string;
          user_id: string;
        };
        Update: {
          caption?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          photo_path?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stories_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      stripe_customers: {
        Row: {
          created_at: string;
          customer_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          expires_at: string | null;
          has_billing_issue: boolean;
          id: string;
          is_sandbox: boolean;
          period_type: string | null;
          product_id: string;
          purchased_at: string | null;
          store: string;
          updated_at: string;
          user_id: string;
          will_renew: boolean;
        };
        ComputedFields: never;
        Insert: {
          expires_at?: string | null;
          has_billing_issue?: boolean;
          id?: string;
          is_sandbox?: boolean;
          period_type?: string | null;
          product_id: string;
          purchased_at?: string | null;
          store: string;
          updated_at?: string;
          user_id: string;
          will_renew?: boolean;
        };
        Update: {
          expires_at?: string | null;
          has_billing_issue?: boolean;
          id?: string;
          is_sandbox?: boolean;
          period_type?: string | null;
          product_id?: string;
          purchased_at?: string | null;
          store?: string;
          updated_at?: string;
          user_id?: string;
          will_renew?: boolean;
        };
        Relationships: [];
      };
      taps: {
        Row: {
          created_at: string;
          id: string;
          receiver_id: string;
          sender_id: string;
          tap_type: Database['public']['Enums']['tap_type'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          receiver_id: string;
          sender_id: string;
          tap_type: Database['public']['Enums']['tap_type'];
        };
        Update: {
          created_at?: string;
          id?: string;
          receiver_id?: string;
          sender_id?: string;
          tap_type?: Database['public']['Enums']['tap_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'taps_receiver_id_fkey';
            columns: ['receiver_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'taps_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_consents: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          user_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          kind: string;
          user_id: string;
          version: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          kind?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [];
      };
      verification_requests: {
        Row: {
          created_at: string;
          gesture_code: string;
          id: string;
          rejection_code: string | null;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          selfie_storage_path: string | null;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gesture_code: string;
          id?: string;
          rejection_code?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          selfie_storage_path?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          gesture_code?: string;
          id?: string;
          rejection_code?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          selfie_storage_path?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'verification_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_legal_consents: {
        Args: {
          p_age_18: boolean;
          p_privacy_version: string;
          p_sensitive_data: boolean;
          p_terms_version: string;
        };
        Returns: undefined;
      };
      admin_approve_verification: { Args: { p_request_id: string }; Returns: string };
      admin_ban_user: {
        Args: { p_reason: string; p_report_id?: string; p_user_id: string };
        Returns: undefined;
      };
      admin_begin_wipe: {
        Args: { p_reason: string; p_report_id?: string; p_user_id: string };
        Returns: undefined;
      };
      admin_clear_status: { Args: { p_reason: string; p_user_id: string }; Returns: undefined };
      admin_count_pending_verifications: { Args: Record<PropertyKey, never>; Returns: number };
      admin_dashboard_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_24h: number;
          banned_users: number;
          new_24h: number;
          new_7d: number;
          open_reports: number;
          open_underage_reports: number;
          premium_active: number;
          total_users: number;
        }[];
      };
      admin_delete_album: {
        Args: { p_album_id: string; p_reason: string; p_report_id?: string };
        Returns: undefined;
      };
      admin_delete_album_photo: {
        Args: { p_photo_id: string; p_reason: string; p_report_id?: string };
        Returns: undefined;
      };
      admin_delete_photo: {
        Args: { p_photo_id: string; p_reason: string; p_report_id?: string };
        Returns: string;
      };
      admin_delete_profile_option: {
        Args: { p_attribute: string; p_key: string };
        Returns: number;
      };
      admin_delete_story: { Args: { p_reason: string; p_story_id: string }; Returns: undefined };
      admin_get_report: {
        Args: { p_report_id: string };
        Returns: {
          admin_note: string;
          created_at: string;
          details: string;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_id: string;
          reported_total_reports: number;
          reporter_id: string;
          reporter_name: string;
          resolved_at: string;
          resolved_by_name: string;
          status: Database['public']['Enums']['report_status'];
        }[];
      };
      admin_get_story: {
        Args: { p_story_id: string };
        Returns: {
          caption: string;
          created_at: string;
          display_name: string;
          expires_at: string;
          id: string;
          photo_path: string;
          user_id: string;
          view_count: number;
        }[];
      };
      admin_get_user: {
        Args: { p_user_id: string };
        Returns: {
          age: number;
          ban_reason: string;
          banned_at: string;
          bio: string;
          display_name: string;
          email: string;
          email_masked: string;
          height_cm: number;
          hide_distance: boolean;
          hide_online: boolean;
          id: string;
          is_banned: boolean;
          is_incognito: boolean;
          locale: string;
          looking_for: string[];
          orientation: string;
          penis_length_cm: number;
          photo_count: number;
          premium_source: string;
          premium_until: string;
          prompts: Json;
          registered_at: string;
          reports_open: number;
          reports_received: number;
          role: string;
          status_expires_at: string;
          status_preset: string;
          status_text: string;
          weight_kg: number;
        }[];
      };
      admin_get_verification: {
        Args: { p_request_id: string };
        Returns: {
          age: number;
          created_at: string;
          display_name: string;
          gesture_code: string;
          id: string;
          photo_paths: string[];
          selfie_storage_path: string;
          status: string;
          user_id: string;
        }[];
      };
      admin_grant_premium: {
        Args: { p_reason: string; p_until: string; p_user_id: string; p_user_message?: string };
        Returns: undefined;
      };
      admin_list_audit: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          action: string;
          admin_id: string;
          admin_name: string;
          created_at: string;
          id: number;
          metadata: Json;
          reason: string;
          report_id: string;
          target_name: string;
          target_user_id: string;
        }[];
      };
      admin_list_profile_options: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attribute: string;
          is_active: boolean;
          key: string;
          label_cs: string;
          label_sk: string;
          profile_count: number;
          sort_order: number;
        }[];
      };
      admin_list_reports: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_status?: Database['public']['Enums']['report_status'];
        };
        Returns: {
          admin_note: string;
          created_at: string;
          details: string;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_age: number;
          reported_id: string;
          reported_is_banned: boolean;
          reported_name: string;
          reported_total_reports: number;
          reporter_id: string;
          resolved_at: string;
          status: Database['public']['Enums']['report_status'];
        }[];
      };
      admin_list_user_albums: {
        Args: { p_reason: string; p_report_id?: string; p_user_id: string };
        Returns: {
          album_id: string;
          created_at: string;
          grant_count: number;
          is_reported: boolean;
          photo_id: string;
          photo_position: number;
          storage_path: string;
          title: string;
        }[];
      };
      admin_list_user_photos: {
        Args: { p_user_id: string };
        Returns: {
          created_at: string;
          id: string;
          position: number;
          storage_path: string;
        }[];
      };
      admin_list_users: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number };
        Returns: {
          age: number;
          created_at: string;
          display_name: string;
          email_masked: string;
          has_profile: boolean;
          id: string;
          is_banned: boolean;
          is_premium: boolean;
          is_verified: boolean;
        }[];
      };
      admin_list_verifications: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          age: number;
          created_at: string;
          display_name: string;
          gesture_code: string;
          id: string;
          photo_count: number;
          user_id: string;
        }[];
      };
      admin_move_profile_option: {
        Args: { p_attribute: string; p_direction: string; p_key: string };
        Returns: undefined;
      };
      admin_reject_verification: {
        Args: { p_code: string; p_reason?: string; p_request_id: string };
        Returns: string;
      };
      admin_report_story: {
        Args: { p_report_id: string };
        Returns: {
          caption: string;
          created_at: string;
          display_name: string;
          expires_at: string;
          id: string;
          photo_path: string;
          user_id: string;
          view_count: number;
        }[];
      };
      admin_revoke_premium: { Args: { p_reason: string; p_user_id: string }; Returns: undefined };
      admin_revoke_verification: {
        Args: { p_reason: string; p_user_id: string };
        Returns: undefined;
      };
      admin_save_profile_option: {
        Args: { p_attribute: string; p_key: string; p_label_cs: string; p_label_sk: string };
        Returns: string;
      };
      admin_search_users: {
        Args: { p_query: string };
        Returns: {
          age: number;
          created_at: string;
          display_name: string;
          email_masked: string;
          id: string;
          is_banned: boolean;
          is_premium: boolean;
        }[];
      };
      admin_set_profile_option_active: {
        Args: { p_active: boolean; p_attribute: string; p_key: string };
        Returns: undefined;
      };
      admin_set_report_status: {
        Args: {
          p_note?: string;
          p_report_id: string;
          p_status: Database['public']['Enums']['report_status'];
        };
        Returns: undefined;
      };
      admin_unban_user: { Args: { p_reason: string; p_user_id: string }; Returns: undefined };
      admin_user_album_summary: {
        Args: { p_report_id?: string; p_user_id: string };
        Returns: {
          album_count: number;
          photo_count: number;
          reported_album: boolean;
        }[];
      };
      admin_user_verification: {
        Args: { p_user_id: string };
        Returns: {
          is_verified: boolean;
          last_reviewed_at: string;
          last_status: string;
          pending_request_id: string;
          verified_at: string;
        }[];
      };
      begin_data_export: { Args: Record<PropertyKey, never>; Returns: undefined };
      begin_verification: { Args: Record<PropertyKey, never>; Returns: string };
      cancel_verification: { Args: Record<PropertyKey, never>; Returns: undefined };
      claim_message_emails: {
        Args: { p_limit?: number };
        Returns: {
          email: string;
          lang: string;
          send_id: string;
          unsubscribe_token: string;
          user_id: string;
        }[];
      };
      claim_push_outbox: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth: string;
          endpoint: string;
          lang: string;
          p256dh: string;
          subscription_id: string;
          type: string;
        }[];
      };
      claim_storage_purge: {
        Args: { p_limit?: number };
        Returns: {
          bucket: string;
          id: number;
          path: string;
        }[];
      };
      clear_my_status: { Args: Record<PropertyKey, never>; Returns: undefined };
      create_story: { Args: { p_caption?: string; p_photo_path: string }; Returns: string };
      delete_conversation_for_me: {
        Args: { p_conversation_id: string; p_revoke_albums?: boolean };
        Returns: undefined;
      };
      discover_farther: {
        Args: {
          p_age_max?: number;
          p_age_min?: number;
          p_looking_for?: string[];
          p_online_only?: boolean;
          p_roles?: string[];
          p_with_photo?: boolean;
        };
        Returns: {
          age: number;
          bio_preview: string;
          display_name: string;
          distance_bucket_km: number;
          id: string;
          is_new: boolean;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          primary_photo_path: string;
          role: string;
          status_preset: string;
          status_text: string;
        }[];
      };
      discover_nearby: {
        Args: {
          p_age_max?: number;
          p_age_min?: number;
          p_limit?: number;
          p_looking_for?: string[];
          p_offset?: number;
          p_online_only?: boolean;
          p_roles?: string[];
          p_with_photo?: boolean;
        };
        Returns: {
          age: number;
          bio_preview: string;
          display_name: string;
          distance_bucket_km: number;
          id: string;
          is_new: boolean;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          primary_photo_path: string;
          role: string;
          status_preset: string;
          status_text: string;
        }[];
      };
      dismiss_album_request: { Args: { p_message_id: string }; Returns: undefined };
      export_cleared_sent_messages: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          cleared_at: string;
          conversation_id: string;
          created_at: string;
          deleted_at: string;
          has_photo: boolean;
          has_voice: boolean;
          with_display_name: string;
        }[];
      };
      export_my_engagement: { Args: Record<PropertyKey, never>; Returns: Json };
      finish_message_emails: { Args: { p_send_ids: string[] }; Returns: undefined };
      finish_storage_purge: { Args: { p_ids: number[] }; Returns: undefined };
      finish_view_once: { Args: { p_message_id: string }; Returns: undefined };
      get_profile: {
        Args: { p_user_id: string };
        Returns: {
          age: number;
          bio: string;
          can_tap: boolean;
          display_name: string;
          distance_bucket_km: number;
          height_cm: number;
          id: string;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          penis_length_cm: number;
          photo_paths: string[];
          private_photos_count: number;
          prompts: Json;
          role: string;
          status_preset: string;
          status_text: string;
          weight_kg: number;
        }[];
      };
      get_profile_albums: {
        Args: { p_user_id: string };
        Returns: {
          album_id: string;
          expires_at: string;
          has_access: boolean;
          photo_count: number;
          photo_paths: string[];
          requested: boolean;
          title: string;
        }[];
      };
      get_shared_album: {
        Args: { p_message_id: string };
        Returns: {
          album_id: string;
          expires_at: string;
          photo_count: number;
          photo_paths: string[];
          status: string;
          title: string;
        }[];
      };
      get_swipe_deck: {
        Args: {
          p_age_max?: number;
          p_age_min?: number;
          p_exclude?: string[];
          p_limit?: number;
          p_looking_for?: string[];
          p_online_only?: boolean;
          p_roles?: string[];
          p_with_photo?: boolean;
        };
        Returns: {
          age: number;
          bio_preview: string;
          display_name: string;
          distance_bucket_km: number;
          id: string;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          photo_paths: string[];
          role: string;
          status_preset: string;
          status_text: string;
        }[];
      };
      has_my_location: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      like_profile: { Args: { p_user_id: string }; Returns: string };
      list_album_grants: {
        Args: { p_album_id: string };
        Returns: {
          display_name: string;
          expires_at: string;
          granted_at: string;
          user_id: string;
        }[];
      };
      list_blocked_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked_at: string;
          display_name: string;
          user_id: string;
        }[];
      };
      list_conversations: {
        Args: { p_conversation_id?: string };
        Returns: {
          conversation_id: string;
          display_name: string;
          is_archived: boolean;
          last_message_at: string;
          last_message_body: string;
          last_message_from_me: boolean;
          last_message_is_photo: boolean;
          last_message_kind: string;
          primary_photo_path: string;
          profile_visible: boolean;
          unread_count: number;
          user_id: string;
        }[];
      };
      list_incoming_likes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          display_name: string;
          liked_at: string;
          primary_photo_path: string;
          user_id: string;
        }[];
      };
      list_matches: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          display_name: string;
          match_id: string;
          matched_at: string;
          primary_photo_path: string;
          user_id: string;
        }[];
      };
      list_profile_views: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          can_tap: boolean;
          display_name: string;
          primary_photo_path: string;
          user_id: string;
          viewed_at: string;
        }[];
      };
      list_taps: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          can_tap_back: boolean;
          created_at: string;
          display_name: string;
          primary_photo_path: string;
          tap_id: string;
          tap_type: Database['public']['Enums']['tap_type'];
          user_id: string;
        }[];
      };
      mark_premium_notice_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      mark_story_viewed: { Args: { p_story_id: string }; Returns: undefined };
      my_account_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          is_banned: boolean;
        }[];
      };
      my_premium_details: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_message: string;
          expires_at: string;
          is_premium: boolean;
          notice_unseen: boolean;
          source: string;
        }[];
      };
      my_premium_status: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_staff_role: {
        Args: Record<PropertyKey, never>;
        Returns: {
          mfa_verified: boolean;
          role: string;
        }[];
      };
      my_stories: {
        Args: Record<PropertyKey, never>;
        Returns: {
          caption: string;
          created_at: string;
          hours_left: number;
          id: string;
          photo_path: string;
          view_count: number;
        }[];
      };
      my_verification_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          challenge_gesture: string;
          has_photos: boolean;
          is_verified: boolean;
          rejection_code: string;
          rejection_reason: string;
          request_created_at: string;
          request_status: string;
          reviewed_at: string;
          verified_at: string;
        }[];
      };
      nearby_profiles: {
        Args: {
          p_age_max?: number;
          p_age_min?: number;
          p_limit?: number;
          p_looking_for?: string[];
          p_offset?: number;
          p_online_only?: boolean;
          p_roles?: string[];
          p_with_photo?: boolean;
        };
        Returns: {
          age: number;
          bio_preview: string;
          display_name: string;
          distance_bucket_km: number;
          id: string;
          is_new: boolean;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          primary_photo_path: string;
          role: string;
          status_preset: string;
          status_text: string;
        }[];
      };
      nearby_stories: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          avatar_path: string;
          caption: string;
          display_name: string;
          distance_bucket_km: number;
          is_mine: boolean;
          is_verified: boolean;
          photo_path: string;
          seen: boolean;
          story_id: string;
          user_id: string;
        }[];
      };
      open_view_once: { Args: { p_message_id: string }; Returns: string };
      profile_views_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          viewer_count: number;
        }[];
      };
      record_profile_view: { Args: { p_user_id: string }; Returns: undefined };
      record_swipe: {
        Args: { p_direction: string; p_target: string };
        Returns: {
          is_match: boolean;
          match_id: string;
        }[];
      };
      release_push_endpoint: { Args: { p_endpoint: string }; Returns: undefined };
      reorder_my_photos: { Args: { p_photo_ids: string[] }; Returns: undefined };
      request_album_access: { Args: { p_user_id: string }; Returns: string };
      reset_passes: { Args: Record<PropertyKey, never>; Returns: number };
      revoke_album_access: { Args: { p_album_id: string; p_user_id: string }; Returns: undefined };
      rewind_last_swipe: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          bio_preview: string;
          display_name: string;
          distance_bucket_km: number;
          id: string;
          is_online: boolean;
          is_verified: boolean;
          looking_for: string[];
          orientation: string;
          photo_paths: string[];
          role: string;
          status_preset: string;
          status_text: string;
        }[];
      };
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string };
        Returns: undefined;
      };
      send_tap: {
        Args: { p_type: Database['public']['Enums']['tap_type']; p_user_id: string };
        Returns: undefined;
      };
      set_conversation_archived: {
        Args: { p_archived: boolean; p_conversation_id: string };
        Returns: undefined;
      };
      set_my_status: {
        Args: { p_hours?: number; p_preset?: string; p_text?: string };
        Returns: string;
      };
      share_album: {
        Args: { p_album_id: string; p_conversation_id: string; p_duration?: string };
        Returns: string;
      };
      start_conversation: { Args: { p_other: string }; Returns: string };
      story_viewers: {
        Args: { p_story_id: string };
        Returns: {
          age: number;
          avatar_path: string;
          display_name: string;
          is_verified: boolean;
          user_id: string;
        }[];
      };
      submit_verification: { Args: { p_consent_version: string; p_path: string }; Returns: string };
      touch_activity: { Args: Record<PropertyKey, never>; Returns: undefined };
      unsend_message: { Args: { p_message_id: string }; Returns: undefined };
      unsubscribe_message_emails: { Args: { p_token: string }; Returns: undefined };
      update_my_location: { Args: { lat: number; lng: number }; Returns: undefined };
      users_with_albums: { Args: { p_user_ids: string[] }; Returns: string[] };
    };
    Enums: {
      report_reason:
        | 'fake_profile'
        | 'harassment'
        | 'spam'
        | 'underage'
        | 'inappropriate_content'
        | 'other'
        | 'illegal_content';
      report_status: 'open' | 'in_review' | 'resolved' | 'dismissed';
      tap_type: 'wave' | 'fire' | 'eyes';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      report_reason: [
        'fake_profile',
        'harassment',
        'spam',
        'underage',
        'inappropriate_content',
        'other',
        'illegal_content',
      ],
      report_status: ['open', 'in_review', 'resolved', 'dismissed'],
      tap_type: ['wave', 'fire', 'eyes'],
    },
  },
} as const;
