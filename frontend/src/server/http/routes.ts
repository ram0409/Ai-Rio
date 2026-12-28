import { aiRoutes } from '../modules/ai';
import { authRoutes } from '../modules/auth';
import { overviewRoutes } from '../modules/overview';
import { notificationRoutes, reminderRoutes } from '../modules/reminders';
import { screenTimeRoutes } from '../modules/screen-time';
import { userRoutes } from '../modules/users';
import { waterRoutes } from '../modules/water';
import { activityRoutes, eyeCareRoutes, mealRoutes, sleepRoutes } from '../modules/wellness';

export const allRoutes = [
  ...authRoutes, ...userRoutes, ...overviewRoutes, ...waterRoutes, ...screenTimeRoutes, ...eyeCareRoutes,
  ...activityRoutes, ...sleepRoutes, ...mealRoutes, ...reminderRoutes, ...notificationRoutes, ...aiRoutes,
];
