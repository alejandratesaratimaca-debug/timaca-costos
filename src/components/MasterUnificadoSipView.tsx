import React from 'react';
import { MasterSipCore } from './sip/MasterSipCore';

export function MasterUnificadoSipView({
  currentUser: _currentUser,
  initialSubTab,
}: {
  currentUser?: any;
  initialSubTab?: 'unificada' | 'consumos' | 'compras' | 'servicios' | 'correcciones';
}) {
  return (
    <div className="w-full min-h-screen bg-white">
      <MasterSipCore embeddedInSigma={true} initialSubTab={initialSubTab} />
    </div>
  );
}

export default MasterUnificadoSipView;
