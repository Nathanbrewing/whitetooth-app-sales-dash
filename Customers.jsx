import React, { useState } from 'react';
import CustomerList from './CustomerList';
import CustomerDetailView from './CustomerDetailView';
import MergeCustomerModal from './MergeCustomerModal';

const Customers = ({ 
    stats, notes, tags, contacts, archivedCustomers, 
    onAddTag, onRemoveTag, onSaveContact, onToggleArchive, 
    onEditNote, onMergeCustomers // Pass this from App.jsx if you have logic there, or we mock it
}) => {
    // State
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);

    // Mock Merge Function (if not passed from App)
    const handleMerge = (source, target) => {
        if (onMergeCustomers) {
            onMergeCustomers(source, target);
        } else {
            alert(`Merged: ${source} -> ${target}\n(Note: To make this permanent, update App.jsx logic)`);
        }
    };

    return (
        <div className="h-[calc(100vh-140px)] -mt-2">
            
            {/* 1. Detail View (If selected) */}
            {selectedCustomer ? (
                <CustomerDetailView 
                    customerName={selectedCustomer}
                    stats={stats}
                    notes={notes}
                    tags={tags}
                    contacts={contacts}
                    onBack={() => setSelectedCustomer(null)}
                    onAddTag={onAddTag}
                    onRemoveTag={onRemoveTag}
                    onSaveContact={onSaveContact}
                    onEditNote={onEditNote}
                    onToggleArchive={() => onToggleArchive(selectedCustomer)}
                    isArchived={archivedCustomers.has(selectedCustomer)}
                />
            ) : (
                // 2. Main List View
                <CustomerList 
                    stats={stats}
                    tags={tags}
                    archivedCustomers={archivedCustomers}
                    selectedCustomer={selectedCustomer}
                    onSelectCustomer={setSelectedCustomer}
                    onOpenMerge={() => setIsMergeModalOpen(true)} // <--- WIRED HERE
                    onUploadContacts={() => alert("Upload logic here")}
                />
            )}

            {/* 3. Merge Modal */}
            <MergeCustomerModal 
                isOpen={isMergeModalOpen}
                onClose={() => setIsMergeModalOpen(false)}
                customerList={stats?.topCustomers || []}
                onMerge={handleMerge}
            />
        </div>
    );
};

export default Customers;