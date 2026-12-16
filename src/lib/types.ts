// Mirrors the backend's Pydantic response models (medconnect-backend/app/schemas).

export type Role = "doctor" | "patient";
export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled" | "expired" | "no_show";
export type CancellationReason = "busy" | "other";

export interface Slot {
  id: number;
  doctor_id: number;
  practice_id: number; // where (and how) this time is: a clinic, or online
  date: string; // YYYY-MM-DD, clinic wall-clock
  start_time: string; // HH:MM:SS, clinic wall-clock
  end_time: string;
  is_booked: boolean;
  is_blocked: boolean;
}

export interface Appointment {
  id: number;
  doctor_id: number;
  patient_id: number;
  slot_id: number;
  status: AppointmentStatus;
  notes: string | null;
  cancelled_by: Role | "admin" | null; // "admin": Hamara Doctor (e.g. the doctor was suspended)
  cancellation_reason: CancellationReason | null;
  cancellation_note: string | null;
  completed_at: string | null;
  /** Closed by the server rather than the doctor: completed because a consultation record was written. */
  completed_automatically: boolean;
  expired_at: string | null;
  /** pending: the doctor never accepted it; confirmed: it was never marked completed (null for older rows). */
  expired_from: "pending" | "confirmed" | null;
  /** For a pending/confirmed appointment: when it closes by itself if nobody acts first. */
  closes_at: string | null;
  created_at: string;
  updated_at: string;
  slot: Slot;
  /** An open request to move it (confirmed only): the time it would move to, held until the doctor answers. */
  requested_slot: Slot | null;
  reschedule_requested_at: string | null;
  reschedule_note: string | null;
  /** How many times it has moved to another time. */
  times_moved: number;
  /** Who asked to move it: the patient (the doctor answers) or the doctor (the patient answers). */
  reschedule_requested_by: Role | null;
  no_show_at: string | null;
  practice_id: number | null;
  practice: PracticeRef | null;
  consultation_type: VisitType;
  fee: string | null; // what it cost when booked (null for older appointments)
  payment: PaymentSummary | null;
}

export interface PatientAppointment extends Appointment {
  /** Whose appointment: the account holder's own, or a family member's. */
  patient: PersonRef | null;
  sharing: SharingSummary | null;
  review: OwnReview | null;
  /** For a completed visit: until when it can be reviewed (and the review edited). */
  review_open_until: string | null;
  follow_up: FollowUpLink | null; // booked from a doctor's follow-up recommendation
}

export interface DoctorAppointment extends Appointment {
  /** booked_by: a family member's appointment, booked by the account holder ("Ayesha Khan (parent)"). */
  patient: { id: number; full_name: string | null; booked_by: string | null; has_photo?: boolean };
  /** Whether the patient's shared history can be opened from this appointment right now. */
  history_access: AccessState | null;
  has_consultation: boolean;
  follow_up: FollowUpLink | null; // booked from the doctor's follow-up recommendation
}

export interface DoctorProfile {
  id: number;
  user_id: number;
  full_name: string | null;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  clinic_name: string | null;
  consultation_fee: string | null; // Decimal, serialised as a string
  bio: string | null;
  city: string | null; // null = set before location existed; the dashboard asks for it
  area: string | null;
  clinic_address: string | null;
  offers_online: boolean;
  pmdc_number: string | null; // printed on prescriptions; needed to issue one
  profile_image_url: string | null;
  title: string | null;
  gender: string | null;
  sub_specialty: string | null;
  languages: string[];
  expertise: string[];
  conditions: string[]; // condition slugs (GET /discovery)
  procedures: string[]; // treatment slugs
  pmdc_registration_type: string | null;
  registration_valid_until: string | null;
  /** The specialty was typed before the list existed: the doctor should choose one. */
  specialty_needs_update: boolean;
  // Listed (findable and bookable) only once an admin has verified the profile.
  verification_status: VerificationStatus;
  verification_note: string | null; // why it was rejected or suspended
  verification_submitted_at: string | null;
  verification_decided_at: string | null;
  missing_fields: string[]; // what's still needed before it can be submitted
  locked_fields: string[]; // can't be changed after verification (full_name, pmdc_number)
}

export type VerificationStatus = "draft" | "pending" | "verified" | "rejected" | "suspended" | "expired";

export interface DoctorPublic {
  id: number;
  full_name: string | null;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  clinic_name: string | null;
  consultation_fee: string | null;
  bio: string | null;
  profile_image_url: string | null;
  city: string | null;
  area: string | null;
  clinic_address: string | null;
  offers_online: boolean;
  pmdc_verified: boolean; // checked by Hamara Doctor against the PMDC register
  rating_average: number | null; // one decimal; null = no reviews yet ("New")
  review_count: number;
  /** The earliest free, bookable time; null = none within the booking window. */
  next_available: { date: string; start_time: string } | null;
  booking_window_days: number;
  title?: string | null;
  gender?: string | null;
  sub_specialty?: string | null;
  languages?: string[];
  expertise?: string[];
  conditions_treated?: NamedRef[];
  treatments_offered?: NamedRef[];
  /** Every way to book (practice × type), and the one that matched the search. */
  options?: PracticeOption[];
  matched?: PracticeOption | null;
  display_fee?: string | null;
  consultation_types?: VisitType[];
  distance_km?: number | null;
}

export interface SearchContext {
  kind: "condition" | "symptom" | "treatment" | null;
  slug: string | null;
  name: string | null;
  specialties: string[];
  emergency_message: string | null;
  disclaimer: string | null;
}

export interface DoctorList {
  items: DoctorPublic[];
  total: number;
  page: number;
  page_size: number;
  context?: SearchContext | null;
}

export interface PatientProfile {
  id: number;
  user_id: number;
  full_name: string | null;
  gender: string | null;
  date_of_birth: string | null;
  phone: string | null;
  emergency_contact: string | null;
  /** The account holder's own profile, or a family member they manage. */
  is_account_holder: boolean;
  relation: Relation;
  archived_at: string | null; // a removed family member whose records are kept
  city?: string | null;
  address?: string | null;
  has_photo?: boolean;
}

/** Who a family member is to the account holder ("self" is the account holder). */
export type Relation = "self" | "child" | "parent" | "spouse" | "sibling" | "other";

/** One of the account's people (who an appointment, follow-up or prescription is for). */
export interface PersonRef {
  id: number;
  full_name: string | null;
  relation: Relation;
  is_account_holder: boolean;
}

export interface Family {
  people: PatientProfile[]; // the account holder first, then family members
  archived: PatientProfile[]; // removed members whose records are kept (they can be restored)
  max_family_members: number;
}

export interface FamilyMemberRemoved {
  outcome: "deleted" | "archived";
  member: PatientProfile;
}

export interface Availability {
  id: number;
  doctor_id: number;
  practice_id: number;
  day_of_week: number; // Monday = 0 ... Sunday = 6
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  is_active: boolean;
}

export interface Schedule {
  practice_id: number | null; // asked for one practice's hours
  slot_duration_minutes: number | null; // the practice's (or common) appointment length; null with no sessions
  booking_window_days: number;
  buffer_minutes: number; // break between appointments
  bookable_until: string; // last day patients can currently book
  sessions: Availability[];
}

export interface BookedOutsideHours {
  appointment_id: number;
  status: AppointmentStatus;
  date: string;
  start_time: string;
  end_time: string;
  patient_name: string | null;
}

/** What a schedule change did to the doctor's bookable times. */
export interface ScheduleChanges {
  opened: number;
  closed: number;
  booked_outside_hours: BookedOutsideHours[];
  /** Bookings now closer to a neighbouring booking than the break. */
  booked_too_close: BookedOutsideHours[];
}

export interface ScheduleSaveResult {
  schedule: Schedule;
  changes: ScheduleChanges;
}

export interface DayOff {
  id: number;
  doctor_id: number;
  date: string;
  reason: string | null;
  is_blocked: boolean;
}

export interface DaysOffResult {
  days: DayOff[];
  changes: ScheduleChanges;
}

export interface MySlot {
  id: number;
  practice_id: number;
  date: string;
  start_time: string;
  end_time: string;
  state: "open" | "booked" | "closed";
  started: boolean;
  /** `requested`: held for this appointment's request to move here (it's still on its own time). */
  appointment: { id: number; status: AppointmentStatus; patient_name: string | null; requested: boolean } | null;
  /** The break after this time before the next one in the session (0 for the last). */
  break_minutes: number;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface VideoToken {
  audio_only?: boolean; // an audio consultation: join with the camera off
  token: string;
  url: string;
  room: string;
  identity: string;
  expires_at: string;
}

export type NotificationType =
  | "booking_requested"
  | "appointment_confirmed"
  | "appointment_completed"
  | "request_not_confirmed"
  | "reminder_day_before"
  | "new_booking"
  | "request_needs_attention"
  | "needs_completion"
  | "appointment_cancelled"
  | "reminder_starting_soon"
  | "call_joined"
  | "history_updated"
  | "consultation_added"
  | "prescription_issued"
  | "prescription_updated"
  | "prescription_cancelled"
  | "review_received"
  | "review_replied"
  | "follow_up_recommended"
  | "follow_up_due"
  | "follow_up_removed"
  | "follow_up_booked"
  | "appointment_expired"
  | "reschedule_requested"
  | "reschedule_withdrawn"
  | "reschedule_accepted"
  | "reschedule_declined"
  | "doctor_verified"
  | "doctor_rejected"
  | "doctor_suspended"
  | "doctor_reinstated"
  | "appointment_no_show"
  | "reschedule_proposed"
  | "payment_confirmed"
  | "payment_failed"
  | "payment_refunded"
  | "reschedule_proposal_accepted"
  | "reschedule_proposal_declined"
  | "payment_received"
  | "registration_expiring"
  | "registration_expired"
  | "assistant_joined"
  | "assistant_invited"
  | "clinical_alert";

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  created_at: string; // ISO timestamp
  read_at: string | null;
  /** The appointment as it is now (live status), not when the notification was written. */
  /** patient_id: whose appointment (the account holder's or a family member's profile). */
  appointment: { id: number; status: AppointmentStatus; date: string; start_time: string; end_time: string; patient_id?: number | null } | null;
}

export interface NotificationState {
  cursor: string;
  unread_count: number;
  latest_id: number;
}

export interface NotificationPage extends NotificationState {
  items: AppNotification[];
  has_more: boolean;
}

// ---- medical history

export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
export type HealthEntryKind =
  | "allergy"
  | "condition"
  | "medication"
  | "diagnosis"
  | "surgery"
  | "note"
  | "family_history"
  | "hospitalization"
  | "lab_result";
/** How a lab value was marked on its report (as entered, never computed). */
export type LabFlag = "high" | "low" | "critical_high" | "critical_low" | "normal" | "abnormal";
/** Who a family-history entry is about. */
export type Relative =
  | "father"
  | "mother"
  | "brother"
  | "sister"
  | "son"
  | "daughter"
  | "grandfather"
  | "grandmother"
  | "uncle"
  | "aunt"
  | "other";
export type EntryStatus = "active" | "stopped" | "resolved";
export type AllergySeverity = "mild" | "moderate" | "severe";
export type RecordSource = "patient" | "consultation";
export type DocumentType = "prescription" | "lab_report" | "xray" | "scan" | "other";

export interface MedicalProfile {
  id: number;
  blood_group: BloodGroup | null;
  height_cm: string | null; // Decimal, as a string
  weight_kg: string | null;
  is_private: boolean;
  updated_at: string;
}

export interface HealthEntry {
  id: number;
  kind: HealthEntryKind;
  title: string;
  details: string | null;
  entry_date: string | null;
  end_date: string | null;
  status: EntryStatus | null;
  severity: AllergySeverity | null;
  reaction: string | null;
  dosage: string | null;
  frequency: string | null;
  /** Family history only: whose condition it is. */
  relative?: Relative | null;
  /** Lab results only: the value and range exactly as the report gives them. */
  test_code?: string | null; // LOINC, when known
  value_num?: number | null;
  value_text?: string | null;
  unit?: string | null;
  ref_low?: number | null;
  ref_high?: number | null;
  ref_text?: string | null;
  flag?: LabFlag | null;
  document_id?: number | null; // the uploaded report it comes from
  provider_name: string | null;
  is_private: boolean;
  source: RecordSource;
  consultation_id: number | null;
  /** Set for a lab result a doctor recorded during that appointment. */
  appointment_id?: number | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentFile {
  id: number;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  has_preview: boolean;
  is_dicom: boolean;
  series_uid: string | null;
  series_description: string | null;
  instance_number: number | null;
  uploaded_at: string;
}

/** A document shared in an appointment's video-call chat (it's also in the patient's record). */
export interface CallDocument {
  /** The share's id: its files open through /appointments/{appointment_id}/call-documents/{id}/files/… */
  id: number;
  appointment_id: number;
  shared_by: Role;
  shared_by_name: string | null;
  created_at: string;
  document: MedicalDocument;
}

export interface MedicalDocument {
  id: number;
  patient_id: number;
  appointment_id: number | null;
  document_type: DocumentType;
  title: string | null;
  description: string | null;
  report_date: string;
  provider_name: string | null;
  is_private: boolean;
  source: RecordSource;
  consultation_id: number | null;
  modality: string | null;
  modality_name: string | null;
  body_part: string | null;
  uploaded_at: string;
  updated_at: string;
  files: DocumentFile[];
}

export interface Consultation {
  id: number;
  appointment_id: number;
  doctor_id: number;
  doctor_name: string | null;
  doctor_specialty: string | null;
  visit_date: string;
  diagnosis: string;
  notes: string | null;
  follow_up: string | null;
  is_private: boolean;
  is_own: boolean; // written by the doctor who is viewing
  medications: HealthEntry[];
  prescription: MedicalDocument | null;
  /** For the patient and the doctor who wrote it only. */
  follow_up_recommendation: FollowUp | null;
  created_at: string;
  updated_at: string;
}

export interface MedicalHistory {
  profile: MedicalProfile | null;
  entries: HealthEntry[];
  documents: MedicalDocument[];
  consultations: Consultation[];
}

export type ShareItemType = "profile" | "entry" | "document" | "consultation";
export interface ShareItemRef {
  type: ShareItemType;
  id: number;
}

export interface AccessState {
  open: boolean;
  /** Why it's closed: pending (opens on accept), cancelled, revoked, expired. */
  reason: "pending" | "cancelled" | "appointment_expired" | "revoked" | "expired" | null;
  ends_on: string;
}

export interface AccessLogEntry {
  action: "viewed_history" | "viewed_document" | "downloaded_document";
  document_id: number | null;
  document_title: string | null;
  times: number;
  first_at: string;
  last_at: string;
}

export interface Sharing {
  appointment_id: number;
  status: "active" | "revoked";
  ended_reason: "patient" | "cancelled" | null;
  ended_at: string | null;
  access: AccessState;
  excluded: ShareItemRef[];
  log: AccessLogEntry[];
}

export interface SharingSummary {
  status: "active" | "revoked";
  access: AccessState;
  excluded_count: number;
  doctor_views: number;
  last_viewed_at: string | null;
}

export interface PatientSummary {
  id: number;
  full_name: string | null;
  gender: string | null;
  date_of_birth: string | null;
  booked_by?: string | null; // a family member, booked by the account holder: "Ayesha Khan (parent)"
}

export interface AppointmentSummary {
  id: number;
  status: AppointmentStatus;
  date: string;
  start_time: string;
  end_time: string;
}

export interface DoctorPatientHistory extends Omit<MedicalHistory, "profile"> {
  patient: PatientSummary;
  appointment: AppointmentSummary;
  access_ends_on: string;
  profile: MedicalProfile | null;
}

export interface OwnConsultation {
  appointment: AppointmentSummary;
  patient: PatientSummary;
  consultation: Consultation | null;
  /** When this appointment is itself a follow-up: the visit it follows up. */
  follow_up_of: FollowUpLink | null;
}

// ---- reviews

export interface StarCount {
  stars: number;
  count: number;
}

export interface DetailScore {
  average: number;
  count: number;
}

export interface RatingSummary {
  average: number | null; // null = no reviews yet
  count: number;
  breakdown: StarCount[]; // 5 stars down to 1
  communication?: DetailScore | null;
  clinic?: DetailScore | null;
  waiting?: DetailScore | null;
}

export interface PublicReview {
  id: number;
  rating: number;
  rating_communication?: number | null;
  rating_clinic?: number | null;
  rating_waiting?: number | null;
  comment: string | null;
  reviewer_name: string; // "Ahmed K." or "Anonymous patient"
  visit_date: string;
  verified_visit: boolean;
  created_at: string;
  reply: string | null;
  replied_at: string | null;
}

export interface ReviewPage {
  summary: RatingSummary;
  items: PublicReview[];
  total: number;
  page: number;
  page_size: number;
}

export interface DoctorReview extends PublicReview {
  appointment_id: number;
}

export interface DoctorReviewPage {
  summary: RatingSummary;
  items: DoctorReview[]; // unreplied first
  total: number;
  unreplied: number;
  page: number;
  page_size: number;
}

export interface OwnReview {
  id: number;
  rating: number;
  rating_communication?: number | null;
  rating_clinic?: number | null;
  rating_waiting?: number | null;
  comment: string | null;
  is_anonymous: boolean;
  reviewer_name: string;
  reply: string | null;
  replied_at: string | null;
  created_at: string;
  updated_at: string;
  editable_until: string;
  can_edit: boolean;
}

// ---- follow-ups

export type FollowUpFlexibility = "exact" | "plus_minus_2_days" | "plus_minus_1_week" | "within_2_weeks_after";
export type ConsultationType = "clinic" | "online";
export type FollowUpFee = "standard" | "free" | "reduced";
export type FollowUpStatus = "recommended" | "booked" | "dismissed" | "expired" | "completed";

export interface FollowUp {
  id: number;
  appointment_id: number; // the original visit
  consultation_id: number;
  doctor_id: number;
  doctor_name: string | null;
  doctor_specialty: string | null;
  patient_id: number;
  patient_name: string | null;
  visit_date: string;
  target_date: string;
  flexibility: FollowUpFlexibility;
  window_start: string;
  window_end: string;
  consultation_type: ConsultationType;
  reason: string;
  fee_type: FollowUpFee;
  fee_amount: string | null;
  fee_label: string;
  status: FollowUpStatus;
  booked: { id: number; status: AppointmentStatus; date: string; start_time: string; in_window: boolean } | null;
  /** The window isn't bookable yet: times appear from this day. */
  bookable_from: string | null;
  can_book: boolean;
  can_edit: boolean;
  dismissed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FollowUpBooking {
  follow_up: FollowUp;
  in_window: Slot[]; // nearest the target first
  after_window: Slot[]; // only when nothing is free in the window
  share_exclusions: ShareItemRef[];
  reason_for_visit: string;
}

export interface FollowUpLink {
  follow_up_id: number;
  original_appointment_id: number;
  original_visit_date: string;
  consultation_type: ConsultationType;
  reason: string;
  fee_label: string;
  in_window: boolean;
}

// ---- the patients' AI assistant

export interface AssistantStatus {
  /** False when the server has no AI key: the chat button isn't shown. */
  available: boolean;
  /** The patient let the assistant read their health record (never the private items). */
  history_access: boolean;
  /** The same for each family member on the account (allowed separately). */
  family_history_access?: { person_id: number; full_name: string | null; history_access: boolean }[];
  /** Agreed to voice mode's notice (speech goes to the browser's speech service). */
  voice_consent: boolean;
  /** ElevenLabs reads voice-mode replies aloud (false: the browser's own voices). */
  spoken_replies?: boolean;
  daily_limit: number;
  used_today: number;
}

export interface AssistantConversationSummary {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AssistantDoctorCard {
  id: number;
  full_name: string | null;
  specialty: string | null;
  consultation_fee: string | null;
  city: string | null;
  area: string | null;
  offers_online: boolean;
  rating_average: number | null;
  review_count: number;
  profile_image_url: string | null;
  next_available: { date: string; start_time: string } | null;
}

export type AssistantCard =
  | { type: "emergency" }
  | { type: "history_access"; person_id?: number; person_name?: string | null } // person_name: a family member
  | { type: "doctors"; items: AssistantDoctorCard[] }
  | {
      type: "times";
      doctor_id: number;
      doctor_name: string | null;
      items: { slot_id: number; date: string; start_time: string; end_time: string }[];
    }
  | { type: "proposal"; proposal_id: number }
  | { type: "voice_confirm"; proposal_id: number };

export interface AssistantMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  cards: AssistantCard[];
  created_at: string;
}

export type ProposalKind = "book" | "cancel" | "reschedule";
export type ProposalStatus = "pending" | "done" | "failed" | "dismissed";

export interface AssistantProposal {
  id: number;
  kind: ProposalKind;
  status: ProposalStatus;
  /** What the card shows: doctor, time, fee... (written by the server when proposed). */
  details: Record<string, string | number | boolean | null>;
  appointment_id: number | null;
  error: string | null;
  created_at: string;
  expires_at: string;
  decided_at: string | null;
}

export interface AssistantConversation {
  id: number;
  title: string;
  messages: AssistantMessage[];
  proposals: AssistantProposal[];
}

// ---- prescriptions

export type RxStatus = "draft" | "issued" | "replaced" | "cancelled";
export type TestCategory = "pathology" | "radiology" | "clinical";
export type DurationUnit = "days" | "weeks" | "months" | "continue";

export interface RxDiagnosis {
  name: string;
  code?: string | null;
}

export interface RxTest {
  name: string;
  category: TestCategory;
  notes?: string | null;
}

export interface RxMedicine {
  name: string;
  generic?: string | null;
  strength?: string | null;
  form?: string | null;
  dose?: string | null; // "1+0+1", "BD", "SOS"… or the doctor's own
  unit?: string | null;
  timing?: string | null; // before_meal, after_meal… or the doctor's own
  duration_value?: number | null;
  duration_unit?: DurationUnit | null;
  instructions?: string | null;
}

export interface RxVitals {
  bp?: string | null;
  pulse?: number | null;
  temperature_f?: string | null; // Decimal as a string
  spo2?: number | null;
  weight_kg?: string | null;
  height_cm?: string | null;
}

export type FollowUpFlexibilityValue = "exact" | "plus_minus_2_days" | "plus_minus_1_week" | "within_2_weeks_after";

export interface RxFollowUp {
  target_date: string;
  flexibility: FollowUpFlexibilityValue;
  consultation_type: "online" | "clinic";
  reason?: string | null;
  fee_type: "standard" | "free" | "reduced";
  fee_amount?: string | null;
}

export interface RxContent {
  complaint: string | null;
  diagnoses: RxDiagnosis[];
  vitals: RxVitals;
  tests: RxTest[];
  medicines: RxMedicine[];
  advice: string | null;
  follow_up: RxFollowUp | null;
}

export interface Prescription {
  id: number;
  number: string;
  appointment_id: number;
  doctor_id: number;
  patient_id: number;
  status: RxStatus;
  version: number;
  replaces_id: number | null;
  replaces_number: string | null;
  content: RxContent;
  patient_info: Record<string, unknown> | null;
  doctor_info: Record<string, unknown> | null;
  issued_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrescriptionSummary {
  id: number;
  number: string;
  appointment_id: number;
  status: RxStatus;
  visit_date: string;
  doctor_name: string | null;
  doctor_specialty: string | null;
  diagnoses: string[];
  medicine_count: number;
  test_count: number;
  is_correction: boolean;
  issued_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
}

export interface RxPatientHeader {
  id: number;
  name: string | null;
  age_years: number | null;
  gender: string | null;
  weight_kg: string | null;
  height_cm: string | null;
  blood_group: string | null;
  allergies: { name: string; severity: string | null; reaction: string | null }[];
  history_shared: boolean;
  booked_by?: string | null; // a family member's visit: "Ayesha Khan (parent)"
  guardian?: string | null; // a child's parent/guardian (printed on the prescription)
}

export interface PrescriptionWorkspace {
  appointment: { id: number; status: AppointmentStatus; date: string; start_time: string; end_time: string; reason_for_visit: string | null };
  patient: RxPatientHeader;
  doctor: {
    name: string | null;
    specialty: string | null;
    qualifications: string | null;
    pmdc_number: string | null;
    clinic_name: string | null;
    city: string | null;
    offers_online: boolean;
  };
  write_blocked: string | null;
  issue_blocked: string | null;
  window_ends_on: string;
  draft: Prescription | null;
  issued: Prescription | null;
  history: PrescriptionSummary[];
  legacy_consultation: boolean;
}

export interface RxPresets {
  profile_key: string;
  profile_label: string;
  complaints: string[];
  diagnoses: RxDiagnosis[];
  tests: RxTest[];
  medicines: RxMedicine[];
  advice: string[];
  follow_up_days: number[];
  default_follow_up_days: number;
  dose_codes: string[];
  units: string[];
  timings: { value: string; label: string; urdu: string | null }[];
  durations: number[];
  /** Dosing notes for the doctor only (never printed), keyed by norm(`${name} ${strength}`). */
  guides: Record<string, string>;
}

export interface MedicineOption {
  name: string;
  generic: string | null;
  strength: string | null;
  form: string | null;
  manufacturer: string | null;
  mine: boolean;
  last_used: RxMedicine | null;
}

export interface TestOption {
  name: string;
  category: TestCategory;
  mine: boolean;
}

export interface DiagnosisOption {
  name: string;
  code: string | null;
  mine: boolean;
}

export interface RxTemplateContent {
  complaint: string | null;
  diagnoses: RxDiagnosis[];
  tests: RxTest[];
  medicines: RxMedicine[];
  advice: string | null;
  follow_up_days: number | null;
}

export interface RxTemplate {
  id: number;
  name: string;
  content: RxTemplateContent;
  updated_at: string;
}


// ---- accounts and roles

export type ViewRole = "patient" | "doctor" | "assistant";

export interface AssistantOf {
  assistant_id: number;
  doctor_id: number;
  doctor_name: string | null;
  can_manage_appointments: boolean;
  can_manage_schedule: boolean;
  can_manage_payments: boolean;
}

export interface Account {
  id: number;
  email: string | null;
  phone: string | null;
  role: Role | "admin";
  roles: Role[];
  email_verified_at: string | null;
  phone_verified_at: string | null;
  verification_required: boolean;
  needs_verification: boolean;
  assistant_of: AssistantOf[];
  pending_assistant_invitations: number;
}

export interface AssistantInvitation {
  id: number;
  doctor_id: number;
  doctor_name: string | null;
  doctor_specialty: string | null;
  status: "invited" | "active" | "declined" | "removed";
  can_manage_appointments: boolean;
  can_manage_schedule: boolean;
  can_manage_payments: boolean;
  invited_at: string;
}

export interface StaffAssistant {
  id: number;
  doctor_id: number;
  name: string | null;
  invite_email: string | null;
  invite_phone: string | null;
  status: "invited" | "active" | "declined" | "removed";
  joined: boolean;
  can_manage_appointments: boolean;
  can_manage_schedule: boolean;
  can_manage_payments: boolean;
  invited_at: string;
  responded_at: string | null;
}

// ---- where and how doctors consult

export type VisitType = "clinic" | "video" | "audio";
export type FacilityKind = "hospital" | "clinic";

export interface Facility {
  id: number;
  name: string;
  kind: FacilityKind;
  city: string;
  area: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
}

export interface FacilitySummary extends Facility {
  doctor_count: number;
  editable: boolean;
  distance_km: number | null;
}

export interface Practice {
  id: number;
  doctor_id: number;
  kind: "clinic" | "online";
  facility: Facility | null;
  fee: string | null;
  offers_video: boolean;
  offers_audio: boolean;
  video_fee: string | null;
  audio_fee: string | null;
  slot_duration_minutes: number;
  phone: string | null;
  booking_notes: string | null;
  is_active: boolean;
  types: VisitType[];
  session_count: number;
}

export interface PracticeRef {
  id: number;
  kind: "clinic" | "online";
  facility: Facility | null;
  phone: string | null;
  booking_notes: string | null;
}

export interface PracticeOption {
  practice_id: number;
  type: VisitType;
  fee: string | null;
  slot_duration_minutes: number;
  facility: Facility | null;
  phone: string | null;
  booking_notes: string | null;
  distance_km: number | null;
}

export interface NamedRef {
  slug: string;
  name: string;
}

export interface DoctorDocument {
  id: number;
  kind: "degree" | "pmdc_certificate" | "other";
  title: string | null;
  content_type: string;
  size_bytes: number;
  original_filename: string;
  uploaded_at: string;
}

// ---- payments

export type PaymentMethod = "cash_at_clinic" | "jazzcash" | "easypaisa" | "bank_transfer" | "card";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "partially_refunded" | "cancelled";

export interface PaymentSummary {
  id: number;
  appointment_id: number;
  amount: string;
  currency: string;
  collector: "doctor" | "medconnect";
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  payer_name: string | null;
  submitted_at: string | null;
  paid_at: string | null;
  failure_reason: string | null;
  refund_due: boolean;
  refunded_amount: string | null;
  refund_reference: string | null;
  refunded_at: string | null;
  settled_at: string | null;
}

export interface PaymentAccount {
  method: PaymentMethod;
  label: string;
  account_title: string;
  account_number: string;
  bank_name: string | null;
}

export interface PaymentOptions {
  online_methods: PaymentAccount[];
  clinic_methods: PaymentMethod[];
  online_payment_required: boolean;
  cancellation_policy: string;
}

export interface DoctorPaymentRow extends PaymentSummary {
  patient_name: string | null;
  appointment_date: string | null;
  consultation_type: VisitType;
}

export interface DoctorPaymentPage {
  items: DoctorPaymentRow[];
  total: number;
  paid_total: string;
  pending_total: string;
  unsettled_total: string;
}

// ---- discovery

export interface SpecialtyItem {
  slug: string;
  name: string;
  plural: string | null;
  description: string | null;
  popular: boolean;
  doctor_count: number;
}

export interface RouteItem {
  slug: string;
  name: string;
  popular: boolean;
  specialties: string[];
  emergency: boolean;
  emergency_message: string | null;
}

export interface DiscoveryReference {
  specialties: SpecialtyItem[];
  conditions: RouteItem[];
  symptoms: RouteItem[];
  treatments: RouteItem[];
  cities: string[];
  areas: Record<string, string[]>;
  titles: string[];
  languages: string[];
  registration_types: string[];
  payments: PaymentOptions;
  contact_verification_required: boolean;
  disclaimer: string;
}

export interface SearchChip {
  key: string;
  value: string;
  label: string;
}

export interface Interpretation {
  query: string;
  filters: Record<string, string>;
  chips: SearchChip[];
  emergency_message: string | null;
  unmatched: string[];
  disclaimer: string | null;
}

export interface HomeSections {
  top_specialties: SpecialtyItem[];
  popular_conditions: RouteItem[];
  common_symptoms: RouteItem[];
  highly_rated: DoctorPublic[];
  newly_verified: DoctorPublic[];
  most_booked: DoctorPublic[];
  available_today: DoctorPublic[];
  online_now: DoctorPublic[];
}

/** The AI scribe on one appointment (GET /appointments/{id}/scribe). */
export type ScribeStatus = "consented" | "recording" | "queued" | "processing" | "ready" | "failed";

export interface ScribeState {
  appointment_id: number;
  /** Switched on for this appointment's doctor, and a call (not an in-clinic visit). */
  available: boolean;
  side: "doctor" | "patient";
  /** The patient has allowed recording. */
  consent: boolean;
  /** null: no session (not allowed yet, or deleted). */
  status: ScribeStatus | null;
  started_at: string | null;
  stopped_at: string | null;
  chunks_received: number;
  max_seconds: number;
  chunk_seconds: number;
}

export interface ScribeSegment {
  seg_id: string;
  speaker: "doctor" | "patient" | "unknown";
  start_ms: number;
  end_ms: number;
  text: string;
  low_confidence: boolean;
  // A line of the final transcript (re-transcribed after the call; the notes cite it).
  final: boolean;
}

export type ScribeField =
  | "summary"
  | "chief_complaint"
  | "hpi"
  | "relevant_history"
  | "medications"
  | "allergies"
  | "assessment"
  | "plan"
  | "follow_up";

export interface ScribeItem {
  id: number;
  field: ScribeField;
  text: string;
  seg_ids: string[];
  /** Every cited transcript line exists (and the doctor said it, for assessment/plan/follow-up). */
  supported: boolean;
  /** Medicines and numbers in the line that none of its cited lines contains: shown as "Check: …". */
  unverified_terms: string[];
  decision: "pending" | "accepted" | "edited" | "rejected";
  edited_text: string | null;
}

/** GET /appointments/{id}/scribe/notes — the AI notes for the doctor's review. */
export interface ScribeNotes {
  appointment_id: number;
  status: ScribeStatus | null;
  error: string | null;
  review_status: "pending_clinician_review" | "reviewed";
  reviewed_at: string | null;
  asr_model: string | null;
  note_model: string | null;
  rules_version: string | null;
  items: ScribeItem[];
  /** The consultation's red flags (clinical alerts). */
  flags: ClinicalAlert[];
  segments: ScribeSegment[];
  transcript_deleted: boolean;
  coverage_note: string;
}

// ---- the doctor's clinical context panel (GET /appointments/{id}/clinical-context)

/** The three levels shown to doctors (SRS FR10.2). */
export type AlertSeverity = "info" | "warning" | "critical";
export type AlertStatus = "open" | "acknowledged" | "resolved" | "dismissed";
export type AlertKind =
  | "red_flag"
  | "allergy"
  | "adverse_reaction"
  | "interaction"
  | "contraindication"
  | "duplicate"
  | "record"
  // Module 10 decision support, from the patient's whole record
  | "severe_allergy"
  | "chronic_condition"
  | "abnormal_result"
  | "allergy_conflict"
  | "trend"
  | "recurring"
  | "risk_factor";
export type Certainty = "confirmed" | "patient_reported" | "suspected" | "inferred";

/** A record item behind an alert or a highlight. */
export interface SupportingItem {
  text: string;
  detail: string | null;
  date: string | null;
  certainty: Certainty | null;
  source_label: string | null;
  ref_type: string | null;
  ref_id: number | null;
  /** A relative's condition: a risk factor, never the patient's diagnosis. */
  family: boolean;
  why: string | null;
}

/** A record behind a decision-support alert (every one is shared with the viewing doctor). */
export interface SourceRef {
  ref_type: "entry" | "consultation" | "profile" | string;
  ref_id: number | null;
  date: string | null;
  /** Who recorded it ("Added by the patient"). */
  label: string;
  /** What it is ("Medicine: Warfarin"). */
  title: string;
}

export interface ClinicalAlert {
  id: number;
  /** appointment: raised in this consultation; patient: Module 10 decision support from the whole record. */
  scope: "appointment" | "patient";
  key: string;
  kind: AlertKind;
  source: "conversation" | "prescription" | "record";
  origin: "rules" | "ai" | "record";
  severity: AlertSeverity;
  /** The finer rank behind the level (0 info, 1 moderate, 2 urgent, 3 critical): for ordering. */
  priority: number;
  /** A medicine interaction listed in DDInter 2.0: its level there. */
  interaction_level: "major" | "moderate" | "minor" | "unknown" | null;
  system: string | null;
  category: string;
  title: string;
  /** Why it matters. */
  reason: string;
  /** The recommended next step (the doctor decides). */
  action: string | null;
  /** The patient's words that raised it (kept after the transcript is deleted). */
  quote: string | null;
  speaker: string | null;
  at_ms: number | null;
  seg_ids: string[];
  labels: string[];
  low_confidence: boolean;
  supporting: SupportingItem[];
  rule_version: string | null;
  /** Patient scope: every record behind it. */
  source_refs: SourceRef[];
  /** Patient scope: values, dates, matches; red_flag, pinned, needs_verification… */
  details: Record<string, unknown> & { red_flag?: boolean; pinned?: boolean; needs_verification?: boolean };
  /** A prescription alert whose medicine left the draft (still listed). */
  inactive_since: string | null;
  status: AlertStatus;
  status_note: string | null;
  decided_at: string | null;
  /** The doctor who acknowledged, resolved or dismissed it. */
  decided_by_name: string | null;
  escalated_at: string | null;
  created_at: string;
  updated_at: string;
}

/** One action on an alert (GET /appointments/{id}/clinical-alerts/{alertId}/history). */
export interface AlertEvent {
  id: number;
  action: "created" | "changed" | "acknowledged" | "resolved" | "dismissed" | "reopened" | "inactive";
  /** null: the system. */
  actor_name: string | null;
  label: string | null;
  note: string | null;
  status_before: string | null;
  status_after: string | null;
  severity: string | null;
  created_at: string;
}

export interface LabSeriesPoint {
  date: string | null;
  value: number;
  flag: LabFlag | null;
  entry_id: number;
  ref_low: number | null;
  ref_high: number | null;
}

/** One test in one unit over time, for the trend chart. */
export interface LabSeries {
  key: string;
  test: string;
  label: string;
  unit: string;
  points: LabSeriesPoint[];
  ref_low: number | null;
  ref_high: number | null;
}

/** GET /appointments/{id}/decision-support (M22): decision support from the patient's whole record. */
export interface DecisionSupport {
  appointment_id: number;
  available: boolean;
  note: string | null;
  red_flags: ClinicalAlert[];
  alerts: ClinicalAlert[];
  dismissed: ClinicalAlert[];
  series: LabSeries[];
  unchecked_medicines: { medicine: string; entry_id: number | null; ingredients: string[]; reason: string; checked: string[] }[];
  unassessed_results: { entry_id: number; test: string; result: string; date: string | null; reason: string }[];
  counts: Record<AlertSeverity, number>;
  run: {
    state: "current" | "failed" | "never_run";
    message: string;
    checked_at: string | null;
    trigger: string | null;
    ddinter_available: boolean;
  };
  disclaimer: string;
  attribution: string;
  versions: Record<string, string>;
  generated_at: string;
}

export interface SummaryItem {
  ref_type: string;
  ref_id: number | null;
  kind: string;
  title: string;
  detail: string | null;
  date: string | null;
  end_date: string | null;
  certainty: Certainty;
  timing: "current" | "past" | "unknown";
  source_label: string;
  status_label: string | null;
  concepts: string[];
  verify: string | null;
  allergy_type: "drug" | "food" | "environmental" | "other" | null;
  severity: string | null;
  reaction: string | null;
  severe: boolean;
  relative: string | null;
}

export interface PatientSummary {
  conditions_current: SummaryItem[];
  conditions_past: SummaryItem[];
  diagnoses: SummaryItem[];
  suspected: SummaryItem[];
  medications_current: SummaryItem[];
  medications_past: SummaryItem[];
  allergies: SummaryItem[];
  adverse_reactions: SummaryItem[];
  family_history: SummaryItem[];
  surgeries: SummaryItem[];
  hospitalizations: SummaryItem[];
  risk_factors: SummaryItem[];
  consultations: {
    id: number;
    date: string | null;
    doctor_name: string | null;
    diagnosis: string | null;
    notes: string | null;
    follow_up: string | null;
    complaint: string | null;
    prescription_number: string | null;
  }[];
  vitals: { values: Record<string, string | number>; date: string | null; source: string } | null;
  documents: {
    id: number;
    type: string;
    title: string | null;
    date: string | null;
    provider_name: string | null;
    modality: string | null;
    body_part: string | null;
    contents_read: boolean;
  }[];
  considerations: { concept: string; text: string; items: string[] }[];
  missing: string[];
  verify: string[];
}

export interface ConversationFinding {
  id: string;
  label: string;
  status: "present" | "uncertain";
  first_at_ms: number;
  quote: string | null;
  seg_id: string | null;
  speaker: string | null;
  duration: string | null;
  labels: string[];
  mentions: number;
}

export type ListeningStateName =
  | "live"
  | "catching_up"
  | "processing"
  | "done"
  | "off"
  | "not_consented"
  | "not_available"
  | "worker_offline";

export interface ListeningState {
  state: ListeningStateName;
  detail: string;
  transcript_lines: number;
  transcribed_until_ms: number;
  worker_last_seen_at: string | null;
}

export interface Highlight {
  concept: string;
  label: string;
  why: string;
  triggered_by: string[];
  items: SupportingItem[];
  family_items: SupportingItem[];
}

export interface ClinicalContext {
  appointment: { id: number; status: string; date: string; start_time: string; consultation_type: string | null; reason: string | null };
  patient: {
    name: string | null;
    age: number | null;
    gender: string | null;
    date_of_birth: string | null;
    booked_by: string | null;
    blood_group: string | null;
    height_cm: number | null;
    weight_kg: number | null;
    bmi: number | null;
  };
  history_available: boolean;
  history_note: string | null;
  summary: PatientSummary | null;
  alerts: ClinicalAlert[];
  insights: {
    findings: ConversationFinding[];
    negatives: { id: string; label: string; first_at_ms: number; quote: string | null; seg_id: string | null; speaker: string | null }[];
    statements: { seg_id: string; quote: string; about: string; at_ms: number }[];
    disclosed: { type: string; label: string; quote: string | null; seg_id: string | null; at_ms: number; in_record: boolean; labels: string[] }[];
    medicines_discussed: {
      name: string;
      ingredients: string[];
      classes: string[];
      speaker: string | null;
      seg_id: string | null;
      at_ms: number | null;
      quote: string | null;
      in_record: boolean;
    }[];
    connections: { title: string; severity: string; parts: { label: string; duration: string | null; at: string }[] }[];
  };
  highlights: Highlight[];
  gaps: {
    by_finding: { trigger: string; label: string; established: string[]; missing: string[] }[];
    general: { text: string; priority: string }[];
    verify: string[];
  };
  consultation_summary: {
    complaint: string | null;
    complaint_source: string | null;
    timeline: { at: string; label: string; duration: string | null; status: string }[];
    findings: string[];
    negatives: string[];
    history_context: string[];
    pending: string[];
  };
  listening: ListeningState;
  /** An open critical red flag: escalation comes before more questions. */
  escalate_first: boolean;
  interaction_note: string;
  disclaimer: string;
  versions: Record<string, string>;
  generated_at: string;
}

/** GET /appointments/{id}/clinical-alerts/open — the call dock's banner. */
export interface OpenClinicalAlerts {
  appointment_id: number;
  alerts: ClinicalAlert[];
  listening: ListeningState;
}
