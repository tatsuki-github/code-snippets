#include <assert.h>
#include <stdio.h>
#include <string.h>

#include "str_trim.h"

int main(void) {
    char buf[] = "  hello world \t\n";
    assert(strcmp(str_trim(buf), "hello world") == 0);
    printf("trim ok\n");
    return 0;
}
