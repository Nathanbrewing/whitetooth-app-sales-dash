import { useState, useEffect } from 'react';
import { get, set } from 'idb-keyval';

export function usePersistence(key, initialValue) {
    const [data, setData] = useState(initialValue);
    const [isLoaded, setIsLoaded] = useState(false);

    // 1. Load from DB on mount
    useEffect(() => {
        get(key).then((val) => {
            if (val) {
                console.log(`Loaded data for ${key}`);
                setData(val);
            }
            setIsLoaded(true);
        });
    }, [key]);

    // 2. Save to DB whenever data changes
    useEffect(() => {
        if (isLoaded && data !== null) {
            set(key, data)
                .then(() => console.log(`Auto-saved ${key}`))
                .catch(err => console.error('Save failed', err));
        }
    }, [key, data, isLoaded]);

    return [data, setData, isLoaded];
}