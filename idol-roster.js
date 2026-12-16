'use strict';
// Active membership for profiles, hashtags, Oshi choices, conversations and new ticket awards.
// Previous tickets and authored content retain their original identifiers.
const members = [
  { id: 'arielle', name: 'Arielle', team: 'NYC50', emoji: '🐰', color: '#b88ad7' },
  { id: 'jaylene', name: 'Jaylene', team: 'NYC50', emoji: '🦄', color: '#f0a5cc' },
  { id: 'z', name: 'Z', team: 'NYC50', emoji: '🪼', color: '#b5a0dc' },
  { id: 'michelle', name: 'Michelle', team: 'LA50', emoji: '✦', color: '#e0abaf' },
  { id: 'zoe', name: 'Zoe', team: 'LA50', emoji: '♡', color: '#afbee7' },
  { id: 'miu', name: 'Miu', team: 'LA50', emoji: '☆', color: '#b5b7d8' },
  { id: 'maggie', name: 'Maggie', team: 'LA50', emoji: '✧', color: '#c6ace7' },
];
const idolIds=members.map(member=>member.id);
module.exports={members,idolIds};
