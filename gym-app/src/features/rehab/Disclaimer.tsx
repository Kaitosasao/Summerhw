import { Notice } from '@/ui/feedback';

export const DISCLAIMER =
  'This app records and tracks your training, measurements, and recovery. It does not provide medical advice, diagnosis, or treatment. If you are recovering from an injury or surgery, follow the instructions of your surgeon, physical therapist, or other clinician. Rehab limits entered in this app should come from your clinician. Stop any exercise and contact your care team if you have severe pain, sudden swelling, a feeling that a joint is giving way or locking, or any new injury.';

export function Disclaimer() {
  return <Notice title="Not medical advice">{DISCLAIMER}</Notice>;
}
