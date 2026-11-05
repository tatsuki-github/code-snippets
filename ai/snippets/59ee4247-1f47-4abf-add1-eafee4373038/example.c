#include <assert.h>
#include <stdio.h>

#include "ring_buffer.h"

RING_BUFFER_DECLARE(IntQueue, int, 3)

int main(void) {
    IntQueue q;
    IntQueue_init(&q);
    assert(IntQueue_push(&q, 1) && IntQueue_push(&q, 2) && IntQueue_push(&q, 3));
    assert(!IntQueue_push(&q, 4)); /* 満杯 */
    int v;
    assert(IntQueue_pop(&q, &v) && v == 1);
    assert(IntQueue_push(&q, 4));
    printf("ring buffer ok\n");
    return 0;
}
