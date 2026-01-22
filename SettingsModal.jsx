import React from 'react';
import * as Icons from './Icons';

const SettingsModal = ({ isOpen, onClose, isDark, setIsDark, textSize, setTextSize, onOpenMerge, onDataUpload }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md p-6 animate-fade-in">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">Settings</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><Icons.X className="w-6 h-6"/></button>
                </div>

                <div className="space-y-6">
                    {/* Appearance */}
                    <div className="space-y-3">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Appearance</h3>
                        
                        <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Dark Mode</span>
                            <button 
                                onClick={() => setIsDark(!isDark)}
                                className={`w-12 h-6 rounded-full p-1 transition-colors ${isDark ? 'bg-blue-600' : 'bg-gray-300'}`}
                            >
                                <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform ${isDark ? 'translate-x-6' : ''}`} />
                            </button>
                        </div>

                        <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                            <div className="flex justify-between mb-2">
                                <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Text Size</span>
                                <span className="text-xs font-bold text-blue-600">{textSize}px</span>
                            </div>
                            <input 
                                type="range" min="12" max="20" 
                                value={textSize} 
                                onChange={(e) => setTextSize(parseInt(e.target.value))}
                                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                            />
                        </div>
                    </div>

                    {/* Data Management (MOVED HERE) */}
                    <div className="space-y-3">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Data Management</h3>
                        
                        <button 
                            onClick={() => { onClose(); onOpenMerge(); }}
                            className="w-full flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors text-sm font-bold"
                        >
                            <span className="flex items-center"><Icons.Merge className="w-4 h-4 mr-2"/> Merge Beer Styles</span>
                            <Icons.ChevronRight className="w-4 h-4"/>
                        </button>

                        <label className="w-full flex items-center justify-between p-3 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/40 transition-colors text-sm font-bold cursor-pointer">
                            <span className="flex items-center"><Icons.Plus className="w-4 h-4 mr-2"/> Append New Data (CSV)</span>
                            <input type="file" accept=".csv" className="hidden" onChange={(e) => { onClose(); onDataUpload(e); }} />
                        </label>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;