import { useEffect, useRef, useState } from 'react';

// Compte à rebours local entre deux polls du serveur.
// - tourne chaque seconde quand le tournoi est en cours ;
// - se resynchronise avec le serveur toutes les 10 s si l'écart dépasse 3 s ;
// - appelle onLevelEnd une seule fois quand le temps arrive à 0.
export function useLevelCountdown(tournament, onLevelEnd) {
  const status = tournament?.status;
  const level = tournament?.current_level;
  const isBreak = tournament?.stats?.isBreak;
  const serverRemaining = tournament?.stats?.timeRemaining;

  const [remaining, setRemaining] = useState(0);
  const serverRef = useRef(serverRemaining);
  const prevRef = useRef(0);
  const firedRef = useRef(false);
  const onEndRef = useRef(onLevelEnd);

  serverRef.current = serverRemaining;
  onEndRef.current = onLevelEnd;

  // Réinitialise à chaque changement de niveau, de statut ou de pause
  useEffect(() => {
    if (serverRemaining === undefined) return;
    setRemaining(serverRemaining);
    firedRef.current = false;
  }, [level, status, isBreak]);

  // Décompte chaque seconde
  useEffect(() => {
    if (status !== 'running') return;
    const id = setInterval(() => {
      setRemaining(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [status, level, isBreak]);

  // Fin de niveau : déclenchée une seule fois
  useEffect(() => {
    if (status === 'running' && prevRef.current > 0 && remaining === 0 && !firedRef.current) {
      firedRef.current = true;
      onEndRef.current?.();
    }
    prevRef.current = remaining;
  }, [remaining, status]);

  // Resynchronisation toutes les 10 s (lit la dernière valeur serveur via la ref)
  useEffect(() => {
    if (status !== 'running') return;
    const id = setInterval(() => {
      const target = serverRef.current;
      if (target === undefined) return;
      setRemaining(prev => (Math.abs(prev - target) > 3 ? target : prev));
    }, 10000);
    return () => clearInterval(id);
  }, [status]);

  return remaining;
}
