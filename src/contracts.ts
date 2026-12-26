export type IntakeKind = 'order' | 'reservation';

export interface IntakePayload {
  businessSlug: string;
  kind: IntakeKind;
  customerName: string;
  customerPhone: string;
  desiredDate: string;
}
