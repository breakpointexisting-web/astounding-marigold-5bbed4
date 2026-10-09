"use client";

import * as React from "react";

/**
 * Permet à la coque de navigation de conserver l'écran courant pendant que
 * l'écran demandé charge ses données hors champ. La vue cible appelle
 * `useNavigationReady` une fois son premier chargement terminé ; elle est
 * alors révélée sans passer par un squelette visible.
 */
type NavigationReadiness = {
  onReady: () => void;
  preloading: boolean;
};

const NavigationReadinessContext = React.createContext<NavigationReadiness | null>(null);

export function PendingNavigationProvider({
  onReady,
  preloading = true,
  children,
}: {
  onReady: () => void;
  preloading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <NavigationReadinessContext.Provider value={{ onReady, preloading }}>
      {children}
    </NavigationReadinessContext.Provider>
  );
}

/** Signale une seule fois que le premier jeu de données de la vue est prêt. */
export function useNavigationReady(ready: boolean) {
  const navigation = React.useContext(NavigationReadinessContext);
  const reported = React.useRef(false);

  React.useEffect(() => {
    if (!ready || !navigation || reported.current) return;
    reported.current = true;
    navigation.onReady();
  }, [ready, navigation]);
}

/** Indique qu'une vue est montée hors champ avant la bascule visuelle. */
export function useIsPreloadingNavigation() {
  return React.useContext(NavigationReadinessContext)?.preloading ?? false;
}
