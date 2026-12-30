// Background tasks must be defined at startup, before any component renders (a headless launch never mounts the router).
import './src/tasks/location';
import './src/tasks/geofence';
import './src/tasks/refresh';
import './src/tasks/heartbeat';

import 'expo-router/entry';
