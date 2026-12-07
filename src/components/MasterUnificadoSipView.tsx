import React from 'react';
import { MasterSipCore } from './sip/MasterSipCore';

export function MasterUnificadoSipView({ currentUser: _currentUser }: { currentUser?: any }) {
  return (
    <div className="w-full min-h-screen bg-[#f4f7f9] rounded-xl overflow-hidden">
      <MasterSipCore />
    </div>
  );
}

export default MasterUnificadoSipView;
