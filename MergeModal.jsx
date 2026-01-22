import React, { useState, useMemo } from 'react';
import * as Icons from './Icons';

const MergeModal = ({ isOpen, onClose, items, aliases, onMerge, type = 'Style' }) => {
    const [selectedSources, setSelectedSources] = useState(new Set());
    const [target, setTarget] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    // Reset state when opening
    React.useEffect(() => {
        if (isOpen) {
            setSelectedSources(new Set());
            setTarget('');
            setSearchTerm('');
        }
    }, [isOpen]);

    // Filter items based on search
    const filteredItems = useMemo(() => {
        return items.filter(i => 
            i.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [items, searchTerm]);

    const toggleSource = (item) => {
        const newSet = new Set(selectedSources);
        if (newSet.has(item)) {
            newSet.delete(item);
            // If we deselect the target, clear the target
            if (target === item) setTarget('');
        } else {
            newSet.add(item);
        }
        setSelectedSources(newSet);
    };

    const handleMerge = () => {
        if (selectedSources.size === 0 || !target) return;
        
        // Remove target from sources list so we don't alias it to itself
        const sourcesArray = Array.from(selectedSources).filter(s => s !== target);
        
        onMerge(sourcesArray, target);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh] animate-fade-in">
                
                {/* HEADER */}
                <div className="p-6 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center">
                            <Icons.Merge className="w-6 h-6 mr-2 text-blue-600"/> 
                            Merge Duplicate {type}s
                        </h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                            <Icons.X className="w-6 h-6"/>
                        </button>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Select all the <b>duplicate/variant</b> names, then choose the <b>Master</b> name they should count towards.
                    </p>
                </div>

                {/* BODY */}
                <div className="flex-1 overflow-hidden flex flex-col p-6 gap-4">
                    
                    {/* SEARCH */}
                    <div className="relative">
                        <Icons.Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400"/>
                        <input 
                            type="text" 
                            placeholder={`Search ${type}s...`} 
                            className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm bg-gray-50 dark:bg-gray-700 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>

                    {/* MULTI-SELECT LIST */}
                    <div className="flex-1 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50/50 dark:bg-gray-900/50">
                        {filteredItems.length === 0 ? (
                            <div className="p-8 text-center text-gray-400 text-sm">No items found.</div>
                        ) : (
                            <div className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filteredItems.map(item => {
                                    const isAliased = aliases[item];
                                    const isSelected = selectedSources.has(item);
                                    
                                    return (
                                        <label 
                                            key={item} 
                                            className={`flex items-center p-3 cursor-pointer transition-colors hover:bg-blue-50 dark:hover:bg-blue-900/20 ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                                        >
                                            <input 
                                                type="checkbox" 
                                                className="w-4 h-4 rounded text-blue-600 border-gray-300 focus:ring-blue-500"
                                                checked={isSelected}
                                                onChange={() => toggleSource(item)}
                                            />
                                            <div className="ml-3 flex-1">
                                                <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{item}</div>
                                                {isAliased && (
                                                    <div className="text-[10px] text-blue-500 flex items-center mt-0.5">
                                                        <Icons.ArrowRight className="w-3 h-3 mr-1"/> Currently maps to: {isAliased}
                                                    </div>
                                                )}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* TARGET SELECTION */}
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800">
                        <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase mb-2">
                            Consolidate {selectedSources.size} selected items into:
                        </div>
                        <select 
                            className="w-full p-2 border border-blue-200 dark:border-blue-700 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                            value={target}
                            onChange={(e) => setTarget(e.target.value)}
                        >
                            <option value="">-- Select Master Style --</option>
                            {/* Allow selecting from the full list, or just the checked ones? Full list is safer. */}
                            {items.map(i => (
                                <option key={i} value={i}>
                                    {i} {selectedSources.has(i) ? '(Selected)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* FOOTER */}
                <div className="p-4 border-t border-gray-100 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-800/50 rounded-b-2xl">
                    <button 
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleMerge}
                        disabled={selectedSources.size === 0 || !target}
                        className="px-6 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                        Confirm Merge ({selectedSources.size})
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MergeModal;