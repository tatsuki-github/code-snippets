#ifndef RING_BUFFER_H
#define RING_BUFFER_H

/* 固定長のリングバッファ（FIFO）。ヘッダーのみ・動的確保なし。 */

#include <stdbool.h>
#include <stddef.h>

#define RING_BUFFER_DECLARE(NAME, TYPE, CAPACITY)                                       \
    typedef struct {                                                                    \
        TYPE items[CAPACITY];                                                           \
        size_t head;                                                                    \
        size_t count;                                                                   \
    } NAME;                                                                             \
    static inline void NAME##_init(NAME *rb) { rb->head = 0; rb->count = 0; }           \
    static inline bool NAME##_push(NAME *rb, TYPE value) {                              \
        if (rb->count == (CAPACITY)) return false;                                      \
        rb->items[(rb->head + rb->count) % (CAPACITY)] = value;                         \
        rb->count++;                                                                    \
        return true;                                                                    \
    }                                                                                   \
    static inline bool NAME##_pop(NAME *rb, TYPE *out) {                                \
        if (rb->count == 0) return false;                                               \
        *out = rb->items[rb->head];                                                     \
        rb->head = (rb->head + 1) % (CAPACITY);                                         \
        rb->count--;                                                                    \
        return true;                                                                    \
    }

#endif /* RING_BUFFER_H */
