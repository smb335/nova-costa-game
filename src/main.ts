/** Точка входу. */
import './styles/main.css';
import { keepDrafts } from './online/draft';
import { joinRoom, showFriendsMenu } from './online/lobby';
import { cleanText } from './online/room';
import { watchForSilence } from './online/turns';
import { listenToButtonsAndKeys } from './ui/input';
import { showMainMenu } from './ui/menu';
import { readStored } from './ui/storage';

listenToButtonsAndKeys();
keepDrafts();
watchForSilence();

// запрошення від друга: адреса гри з ?g=КОД
const inviteCode = cleanText(new URLSearchParams(location.search).get('g')).toUpperCase();
if (!inviteCode) showMainMenu();
else if (readStored('name', '')) void joinRoom(inviteCode);
else showFriendsMenu(inviteCode);
