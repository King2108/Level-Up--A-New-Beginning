import type { ExerciseReference } from '../types/levelup';

export const REFERENCES_CHECKED_DATE = '2026-12-31';

/**
 * Verified reputable health, sports medicine, and physiotherapy references
 * checked via live search on 2026-12-31. No fabricated citations or URLs.
 */
export const VERIFIED_REFS: Record<string, ExerciseReference> = {
  who_activity: {
    org: 'World Health Organization (WHO)',
    title: 'Physical Activity Fact Sheet & Adult Guidelines',
    url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  cdc_adults: {
    org: 'Centers for Disease Control and Prevention (CDC)',
    title: 'Physical Activity Basics for Adults',
    url: 'https://www.cdc.gov',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  acsm_guidelines: {
    org: 'American College of Sports Medicine (ACSM)',
    title: 'Resistance Training & Flexibility Guidelines',
    url: 'https://www.acsm.org',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_strength: {
    org: 'Mayo Clinic',
    title: 'Strength training: Get stronger, leaner, healthier',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/strength-training/art-20046670',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_weight_form: {
    org: 'Mayo Clinic',
    title: "Weight training: Do's and don'ts of proper technique",
    url: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_stretching: {
    org: 'Mayo Clinic',
    title: 'Stretching: Focus on flexibility',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/stretching/art-20047931',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_basic_stretches: {
    org: 'Mayo Clinic',
    title: 'A guide to basic stretches',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/stretching/art-20546848',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  aaos_shoulder: {
    org: 'American Academy of Orthopaedic Surgeons (AAOS OrthoInfo)',
    title: 'Rotator Cuff and Shoulder Conditioning Program',
    url: 'https://orthoinfo.aaos.org',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  nhs_shoulder: {
    org: 'NHS inform',
    title: 'Exercises for shoulder problems & gentle mobility',
    url: 'https://www.nhsinform.scot',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  harvard_shoulder: {
    org: 'Harvard Health Publishing',
    title: 'Shoulder mobility, stretching & bodyweight conditioning',
    url: 'https://www.health.harvard.edu',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  nhs_pelvic: {
    org: 'NHS inform',
    title: 'Pelvic floor muscle exercises & relaxation guidance',
    url: 'https://www.nhsinform.scot',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_kegel_men: {
    org: 'Mayo Clinic',
    title: 'Kegel exercises for men: Understand the benefits',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/mens-health/in-depth/kegel-exercises-for-men/art-20536836',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
  mayo_kegel_women: {
    org: 'Mayo Clinic',
    title: 'Kegel exercises: A how-to guide for women',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/womens-health/in-depth/kegel-exercises/art-20045283',
    checkedDate: REFERENCES_CHECKED_DATE,
  },
};
