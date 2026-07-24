import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

const en: Record<string, string> = {
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.create': 'Create',
  'common.search': 'Search',
  'common.loading': 'Loading…',
  'common.retry': 'Try again',
  'common.signOut': 'Sign out',
  'common.language': 'Language',

  'nav.dashboard': 'Dashboard',
  'nav.courses': 'Courses',
  'nav.categories': 'Categories',
  'nav.advertisements': 'Advertisements',
  'nav.finance': 'Finance',
  'nav.transactions': 'Transactions',
  'nav.coupons': 'Coupons',
  'nav.users': 'Users',
  'nav.enrollments': 'Enrollments',
  'nav.instructors': 'Teachers',
  'nav.members': 'Members',
  'nav.roles': 'Roles',
  'nav.notifications': 'Notifications',
  'nav.activity': 'Activity log',
  'nav.settings': 'Settings',
  'nav.profile': 'Profile',

  'notifications.title': 'Notifications',
  'notifications.description':
    'Everything the platform has sent, and a way to send one directly.',
  'notifications.send': 'Send',
  'notifications.empty':
    'Nothing sent yet, notifications raised by the platform will appear here.',
  'notifications.allTypes': 'All types',
  'notifications.readAndUnread': 'Read & unread',
  'notifications.unreadOnly': 'Unread only',
  'notifications.readOnly': 'Read only',
  'notifications.unread': 'Unread',
  'notifications.recipient': 'Recipient',

  'errors.unauthorized': 'You need to sign in to do that.',
  'errors.forbidden': "You don't have permission to do that.",
  'errors.notFound': "We couldn't find what you were looking for.",
  'errors.serverError': 'Something went wrong on our side. Please try again.',
  'errors.validation': 'Some of the details you entered need fixing.',
  'errors.profileIncomplete':
    'Complete your profile before submitting it for review.',
  'errors.alreadyApproved': 'Your profile has already been approved.',
  'errors.alreadyUnderReview': 'Your application is already under review.',
  'errors.noActiveOrganization': 'No active organization.',

  'success.saved': 'Saved.',
  'success.deleted': 'Deleted.',
  'success.created': 'Created.',
  'success.updated': 'Updated.',
  'success.profileSubmitted':
    'Your application has been submitted for review.',
  'success.applicationResubmitted':
    "Application resubmitted, we'll review it shortly.",
  'success.notificationSent': 'Notification sent.',
};

const ne: Record<string, string> = {
  'common.save': 'सुरक्षित गर्नुहोस्',
  'common.cancel': 'रद्द गर्नुहोस्',
  'common.delete': 'मेट्नुहोस्',
  'common.edit': 'सम्पादन',
  'common.create': 'सिर्जना',
  'common.search': 'खोज्नुहोस्',
  'common.loading': 'लोड हुँदै…',
  'common.retry': 'पुनः प्रयास',
  'common.signOut': 'साइन आउट',
  'common.language': 'भाषा',

  'nav.dashboard': 'ड्यासबोर्ड',
  'nav.courses': 'पाठ्यक्रम',
  'nav.categories': 'श्रेणीहरू',
  'nav.advertisements': 'विज्ञापन',
  'nav.finance': 'वित्त',
  'nav.transactions': 'कारोबार',
  'nav.coupons': 'कुपन',
  'nav.users': 'प्रयोगकर्ता',
  'nav.enrollments': 'भर्ना',
  'nav.instructors': 'शिक्षक',
  'nav.members': 'सदस्यहरू',
  'nav.roles': 'भूमिकाहरू',
  'nav.notifications': 'सूचनाहरू',
  'nav.activity': 'गतिविधि लग',
  'nav.settings': 'सेटिङ',
  'nav.profile': 'प्रोफाइल',

  'notifications.title': 'सूचनाहरू',
  'notifications.description':
    'प्लेटफर्मले पठाएका सबै सूचनाहरू, र सिधै पठाउने तरिका।',
  'notifications.send': 'पठाउनुहोस्',
  'notifications.empty':
    'अहिलेसम्म केही पठाइएको छैन, प्लेटफर्मका सूचनाहरू यहाँ देखिनेछन्।',
  'notifications.allTypes': 'सबै प्रकार',
  'notifications.readAndUnread': 'पढेको र नपढेको',
  'notifications.unreadOnly': 'नपढेको मात्र',
  'notifications.readOnly': 'पढेको मात्र',
  'notifications.unread': 'नपढेको',
  'notifications.recipient': 'प्रापक',

  'errors.unauthorized': 'यो गर्न साइन इन गर्नुपर्छ।',
  'errors.forbidden': 'तपाईंलाई यो गर्ने अनुमति छैन।',
  'errors.notFound': 'खोजिएको कुरा फेला परेन।',
  'errors.serverError': 'हाम्रो तर्फबाट केही गडबड भयो। पुनः प्रयास गर्नुहोस्।',
  'errors.validation': 'तपाईंले भर्नुभएका केही विवरण मिलाउनुपर्छ।',
  'errors.profileIncomplete':
    'समीक्षाका लागि पठाउनु अघि आफ्नो प्रोफाइल पूरा गर्नुहोस्।',
  'errors.alreadyApproved': 'तपाईंको प्रोफाइल पहिले नै स्वीकृत भइसकेको छ।',
  'errors.alreadyUnderReview': 'तपाईंको आवेदन पहिले नै समीक्षामा छ।',
  'errors.noActiveOrganization': 'कुनै सक्रिय संस्था छैन।',

  'success.saved': 'सुरक्षित भयो।',
  'success.deleted': 'मेटियो।',
  'success.created': 'सिर्जना भयो।',
  'success.updated': 'अद्यावधिक भयो।',
  'success.profileSubmitted': 'तपाईंको आवेदन समीक्षाका लागि पठाइयो।',
  'success.applicationResubmitted':
    'आवेदन पुनः पठाइयो, हामी चाँडै समीक्षा गर्नेछौं।',
  'success.notificationSent': 'सूचना पठाइयो।',
};

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const database = drizzle(pool, { schema });

  const rows = [
    ...Object.entries(en).map(([key, value]) => ({ locale: 'en', key, value })),
    ...Object.entries(ne).map(([key, value]) => ({ locale: 'ne', key, value })),
  ];

  for (const row of rows) {
    await database
      .insert(schema.translations)
      .values(row)
      .onConflictDoUpdate({
        target: [schema.translations.locale, schema.translations.key],
        set: { value: row.value, updatedAt: new Date() },
      });
  }

  const missing = Object.keys(en).filter((key) => !(key in ne));
  if (missing.length > 0) {
    console.warn(
      `${missing.length} key(s) not translated to Nepali, they will fall back to English:\n  ${missing.join('\n  ')}`,
    );
  }

  console.log(`Seeded ${rows.length} translations (en: ${Object.keys(en).length}, ne: ${Object.keys(ne).length})`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
