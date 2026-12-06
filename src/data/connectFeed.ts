import { ConnectPost, IdeaLifecycleStage } from '../types/edvanta';

export const IDEA_LIFECYCLE_STAGES: IdeaLifecycleStage[] = [
  'Proposed',
  'Community feedback',
  'AI analysis',
  'Expert review',
  'Approved resource or implementation',
  'Impact feedback',
];

/**
 * Demo Community Feed (Local Preview Only)
 * Posts and comments remain in browser memory until Supabase persistence is connected.
 */
export const DEMO_CONNECT_POSTS: ConnectPost[] = [
  {
    id: 'post-1',
    category: 'Classroom Ideas',
    title: 'Using local bazaar weights to teach Grade 5 Unitary Method & Decimals',
    body: 'Instead of abstract textbook numbers, I bring 250g, 500g, and 1kg packets of lentils and ask students in pairs to calculate unit prices per 100g. Engagement jumped immediately, especially for students who help at family shops.',
    authorName: 'Sadia Tariq',
    authorLocation: 'Multan, Punjab',
    gradeSubject: 'Grade 5 · Mathematics',
    lifecycleStage: 'AI analysis',
    aiSummaryNote: 'AI Summary (Not Expert Approval): Practical concrete-pictorial-abstract framing aligned with PCTB Chapter 6 Unitary Method; suggested for peer review on bilingual Urdu/English word problem templates.',
    votes: 18,
    hasVoted: false,
    comments: [
      {
        id: 'c-101',
        authorName: 'Kamran Siddiqui',
        authorRole: 'Primary Math Teacher, Sukkur',
        text: 'Works wonderfully with rupee coin cutouts too. Would love a printable bilingual station sheet for this.',
        createdAt: '2 days ago',
      },
    ],
    attributionLicense: 'Attributed to Sadia Tariq · Non-commercial educator sharing (CC BY-NC)',
    createdAt: '3 days ago',
    isDemo: true,
  },
  {
    id: 'post-2',
    category: 'Teaching Challenges',
    title: 'Managing mixed English/Urdu reading fluency in Grade 7 Science',
    body: 'Half of my class understands scientific concepts quickly when explained in Urdu, while assessments require English terminology. How are other government and low-fee private school teachers bridging vocabulary without doubling prep time?',
    authorName: 'Farhan Raza',
    authorLocation: 'Rawalpindi, Punjab',
    gradeSubject: 'Grade 7 · General Science',
    lifecycleStage: 'Community feedback',
    aiSummaryNote: null,
    votes: 24,
    hasVoted: false,
    comments: [
      {
        id: 'c-102',
        authorName: 'Nadia Hussain',
        authorRole: 'Science Coordinator, Karachi',
        text: 'We use a 5-word bilingual glossary box at the top of every worksheet so students see the Urdu meaning alongside the English exam term.',
        createdAt: '1 day ago',
      },
    ],
    attributionLicense: 'Attributed to Farhan Raza · Non-commercial educator sharing (CC BY-NC)',
    createdAt: '4 days ago',
    isDemo: true,
  },
  {
    id: 'post-3',
    category: 'Learning Resources',
    title: 'Competency-based 15-minute diagnostic warmups for Grade 9 Kinematics',
    body: 'Structured 4 short conceptual graph-reading checks (distance-time vs speed-time) before starting numericals. Helps spot students confusing slope with area early.',
    authorName: 'Dr. Humaira Khan',
    authorLocation: 'Peshawar, KP',
    gradeSubject: 'Grade 9 · Physics',
    lifecycleStage: 'Expert review',
    aiSummaryNote: 'AI Summary (Not Expert Approval): Addresses SLOs on graphical motion analysis; currently queued for Physics subject reviewer verification.',
    votes: 31,
    hasVoted: false,
    comments: [],
    attributionLicense: 'Attributed to Dr. Humaira Khan · Non-commercial educator sharing (CC BY-NC)',
    createdAt: '5 days ago',
    isDemo: true,
  },
  {
    id: 'post-4',
    category: 'Product Suggestions',
    title: 'Allow saving a school-wide Urdu + English header template for exam papers',
    body: 'Before printing term papers, every teacher has to re-type school name, exam date, and "Time Allowed / Total Marks" box. A one-tap school header preset inside Profile would save 10 minutes per paper.',
    authorName: 'Zainab Malik',
    authorLocation: 'Lahore, Punjab',
    gradeSubject: 'Platform Feedback · Edvanta Ideas',
    lifecycleStage: 'Proposed',
    aiSummaryNote: null,
    votes: 42,
    hasVoted: false,
    comments: [
      {
        id: 'c-103',
        authorName: 'Bilal Ahmed',
        authorRole: 'High School Teacher, Islamabad',
        text: 'Seconding this — especially with space for Student Name, Roll Number, and Section.',
        createdAt: '18 hours ago',
      },
    ],
    attributionLicense: 'Attributed to Zainab Malik · Product suggestion',
    createdAt: '6 days ago',
    isDemo: true,
  },
];
