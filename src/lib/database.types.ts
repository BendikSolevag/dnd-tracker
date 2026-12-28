
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "campaign_invites": {
                  Row: {
                    "accepted_at": string | null,"campaign_id": string,"created_at": string,"email": string | null,"id": string,"role": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"campaign_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"role"?: string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"campaign_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"role"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_invites_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_members": {
                  Row: {
                    "campaign_id": string,"created_at": string,"id": string,"role": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"id"?: string,"role": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"id"?: string,"role"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_members_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"owner_id": string,"ruleset": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"ruleset"?: string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"ruleset"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"character_choices": {
                  Row: {
                    "character_id": string,"choice_key": string,"created_at": string,"id": string,"source": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "character_id": string,"choice_key": string,"created_at"?: string,"id"?: string,"source"?: string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "character_id"?: string,"choice_key"?: string,"created_at"?: string,"id"?: string,"source"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_choices_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    }
                  ]
                },"character_classes": {
                  Row: {
                    "casting": string | null,"casting_ability": string | null,"character_id": string,"class_slug": string,"created_at": string,"hit_die": number | null,"id": string,"level": number,"sort_order": number,"subclass": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "casting"?: string | null,"casting_ability"?: string | null,"character_id": string,"class_slug": string,"created_at"?: string,"hit_die"?: number | null,"id"?: string,"level"?: number,"sort_order"?: number,"subclass"?: string,"updated_at"?: string
                  }
                  Update: {
                    "casting"?: string | null,"casting_ability"?: string | null,"character_id"?: string,"class_slug"?: string,"created_at"?: string,"hit_die"?: number | null,"id"?: string,"level"?: number,"sort_order"?: number,"subclass"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_classes_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    }
                  ]
                },"character_items": {
                  Row: {
                    "attuned": boolean,"character_id": string,"container_id": string | null,"created_at": string,"custom": NonNullable<Json>,"equipped": boolean,"id": string,"notes": string,"quantity": number,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attuned"?: boolean,"character_id": string,"container_id"?: string | null,"created_at"?: string,"custom": NonNullable<Json>,"equipped"?: boolean,"id"?: string,"notes"?: string,"quantity"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "attuned"?: boolean,"character_id"?: string,"container_id"?: string | null,"created_at"?: string,"custom"?: NonNullable<Json>,"equipped"?: boolean,"id"?: string,"notes"?: string,"quantity"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_items_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "character_items_container_id_fkey"
      columns: ["container_id"]
isOneToOne: false
      referencedRelation: "character_items"
      referencedColumns: ["id"]
    }
                  ]
                },"character_overrides": {
                  Row: {
                    "character_id": string,"created_at": string,"id": string,"label": string,"op": string,"target": string,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "character_id": string,"created_at"?: string,"id"?: string,"label"?: string,"op"?: string,"target": string,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "character_id"?: string,"created_at"?: string,"id"?: string,"label"?: string,"op"?: string,"target"?: string,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_overrides_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    }
                  ]
                },"character_resources": {
                  Row: {
                    "character_id": string,"created_at": string,"id": string,"key": string,"label": string,"max": number | null,"recharge": string,"sort_order": number,"updated_at": string,"used": number
                  }
                  ComputedFields: never
                  Insert: {
                    "character_id": string,"created_at"?: string,"id"?: string,"key": string,"label"?: string,"max"?: number | null,"recharge"?: string,"sort_order"?: number,"updated_at"?: string,"used"?: number
                  }
                  Update: {
                    "character_id"?: string,"created_at"?: string,"id"?: string,"key"?: string,"label"?: string,"max"?: number | null,"recharge"?: string,"sort_order"?: number,"updated_at"?: string,"used"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_resources_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    }
                  ]
                },"character_spells": {
                  Row: {
                    "always_prepared": boolean,"character_id": string,"class_slug": string,"created_at": string,"custom": NonNullable<Json>,"id": string,"prepared": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "always_prepared"?: boolean,"character_id": string,"class_slug"?: string,"created_at"?: string,"custom": NonNullable<Json>,"id"?: string,"prepared"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "always_prepared"?: boolean,"character_id"?: string,"class_slug"?: string,"created_at"?: string,"custom"?: NonNullable<Json>,"id"?: string,"prepared"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_spells_character_id_fkey"
      columns: ["character_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id"]
    }
                  ]
                },"characters": {
                  Row: {
                    "ability_scores": NonNullable<Json>,"background": string,"campaign_id": string,"conditions": (string)[],"created_at": string,"currency": NonNullable<Json>,"death_saves": NonNullable<Json>,"exhaustion": number,"hit_dice_spent": NonNullable<Json>,"hp_current": number,"hp_max_override": number | null,"hp_temp": number,"id": string,"inspiration": boolean,"name": string,"notes": NonNullable<Json>,"owner_id": string | null,"ruleset": string,"species": string,"speed": number,"updated_at": string,"wiki_page_id": string | null,"xp": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ability_scores"?: NonNullable<Json>,"background"?: string,"campaign_id": string,"conditions"?: (string)[],"created_at"?: string,"currency"?: NonNullable<Json>,"death_saves"?: NonNullable<Json>,"exhaustion"?: number,"hit_dice_spent"?: NonNullable<Json>,"hp_current"?: number,"hp_max_override"?: number | null,"hp_temp"?: number,"id"?: string,"inspiration"?: boolean,"name": string,"notes"?: NonNullable<Json>,"owner_id"?: string | null,"ruleset"?: string,"species"?: string,"speed"?: number,"updated_at"?: string,"wiki_page_id"?: string | null,"xp"?: number
                  }
                  Update: {
                    "ability_scores"?: NonNullable<Json>,"background"?: string,"campaign_id"?: string,"conditions"?: (string)[],"created_at"?: string,"currency"?: NonNullable<Json>,"death_saves"?: NonNullable<Json>,"exhaustion"?: number,"hit_dice_spent"?: NonNullable<Json>,"hp_current"?: number,"hp_max_override"?: number | null,"hp_temp"?: number,"id"?: string,"inspiration"?: boolean,"name"?: string,"notes"?: NonNullable<Json>,"owner_id"?: string | null,"ruleset"?: string,"species"?: string,"speed"?: number,"updated_at"?: string,"wiki_page_id"?: string | null,"xp"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "characters_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "characters_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "characters_wiki_page_id_fkey"
      columns: ["wiki_page_id"]
isOneToOne: false
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name": string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"wiki_links": {
                  Row: {
                    "created_at": string,"from_page_id": string,"id": string,"to_page_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_page_id": string,"id"?: string,"to_page_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"from_page_id"?: string,"id"?: string,"to_page_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wiki_links_from_page_id_fkey"
      columns: ["from_page_id"]
isOneToOne: false
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wiki_links_to_page_id_fkey"
      columns: ["to_page_id"]
isOneToOne: false
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"wiki_page_models": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"page_id": string,"size_bytes": number,"storage_path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"page_id": string,"size_bytes": number,"storage_path": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"page_id"?: string,"size_bytes"?: number,"storage_path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wiki_page_models_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"wiki_page_secrets": {
                  Row: {
                    "body": NonNullable<Json>,"created_at": string,"id": string,"page_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": NonNullable<Json>,"created_at"?: string,"id"?: string,"page_id": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"page_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wiki_page_secrets_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"wiki_pages": {
                  Row: {
                    "attributes": NonNullable<Json>,"body": NonNullable<Json>,"body_text": string,"campaign_id": string,"created_at": string,"created_by": string | null,"height_cm": number | null,"id": string,"parent_id": string | null,"search": unknown,"slug": string,"summary": string,"title": string,"type": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"body"?: NonNullable<Json>,"body_text"?: string,"campaign_id": string,"created_at"?: string,"created_by"?: string | null,"height_cm"?: number | null,"id"?: string,"parent_id"?: string | null,"search"?: never,"slug": string,"summary"?: string,"title": string,"type"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"body"?: NonNullable<Json>,"body_text"?: string,"campaign_id"?: string,"created_at"?: string,"created_by"?: string | null,"height_cm"?: number | null,"id"?: string,"parent_id"?: string | null,"search"?: never,"slug"?: string,"summary"?: string,"title"?: string,"type"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wiki_pages_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wiki_pages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wiki_pages_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"wiki_revisions": {
                  Row: {
                    "body": NonNullable<Json>,"created_at": string,"edited_by": string | null,"id": string,"page_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": NonNullable<Json>,"created_at"?: string,"edited_by"?: string | null,"id"?: string,"page_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"created_at"?: string,"edited_by"?: string | null,"id"?: string,"page_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wiki_revisions_edited_by_fkey"
      columns: ["edited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wiki_revisions_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "wiki_pages"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"save_character_build":
{ Args: { "p_build": Json,"p_character_id": string }; Returns: undefined
                           },
"get_invite":
{ Args: { "p_token": string }; Returns: {
              "campaign_name": string,"role": string
            }[]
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
