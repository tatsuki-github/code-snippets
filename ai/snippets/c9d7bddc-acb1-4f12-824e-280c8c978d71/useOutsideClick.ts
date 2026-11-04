import { useEffect, useRef } from 'react';

const useOutsideClick = (
    ref: React.RefObject<HTMLElement | null> | React.RefObject<HTMLElement | null>[],
    callback: () => void,
    /** このセレクタに一致する要素（またはその子）へのクリックは「外側」扱いにしない */
    ignoreSelector?: string
) => {
    const callbackRef = useRef(callback);

    // callbackの最新値をrefに保持
    useEffect(() => {
        callbackRef.current = callback;
    }, [callback]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const rawTarget = event.target as Node | null;
            if (rawTarget && ignoreSelector) {
                const element =
                    rawTarget instanceof Element ? rawTarget : rawTarget.parentElement;
                if (element?.closest(ignoreSelector)) {
                    return;
                }
            }

            const refs = Array.isArray(ref) ? ref : [ref];
            const isClickInside = refs.some((r) => r.current && r.current.contains(event.target as Node));
            if (!isClickInside) {
                callbackRef.current();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [ref, ignoreSelector]);
};

export default useOutsideClick;
