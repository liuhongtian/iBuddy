#import <Cocoa/Cocoa.h>

@interface Buddy : NSObject <NSApplicationDelegate>
@property(strong) NSStatusItem *item;
@property(strong) NSMenuItem *connection, *count, *mute;
@property(strong) NSMutableData *buffer;
@end
@implementation Buddy
- (NSMenuItem*)add:(NSString*)title action:(NSString*)command {
    NSMenuItem *row=[[NSMenuItem alloc] initWithTitle:title action:command?@selector(select:):NULL keyEquivalent:@""];
    row.representedObject=command;
    row.target=self;
    [self.item.menu addItem:row];
    return row;
}
- (void)select:(NSMenuItem*)sender {
    printf("%s\n", [sender.representedObject UTF8String]); fflush(stdout);
}
- (void)update:(NSData*)data {
    if(!data.length){ [NSApp terminate:nil];return; }
    [self.buffer appendData:data];
    for(;;){
        NSRange r=[self.buffer rangeOfData:[NSData dataWithBytes:"\n" length:1] options:0 range:NSMakeRange(0,self.buffer.length)];
        if(r.location==NSNotFound)break;
        NSString *line=[[NSString alloc] initWithData:[self.buffer subdataWithRange:NSMakeRange(0,r.location)] encoding:NSUTF8StringEncoding];
        [self.buffer replaceBytesInRange:NSMakeRange(0,r.location+1) withBytes:NULL length:0];
        NSArray *fields=[line componentsSeparatedByString:@"\t"];
        if(fields.count!=5)continue;
        self.connection.title=fields[0]; self.count.title=fields[1];
        self.mute.hidden=[fields[2] isEqualToString:@"-"];
        self.mute.state=[fields[2] boolValue]?NSControlStateValueOn:NSControlStateValueOff;
        self.item.button.title=[fields[3] intValue]?[NSString stringWithFormat:@" %@",fields[3]]:@"";
        self.item.button.toolTip=[NSString stringWithFormat:@"%@\n%@\n%@",fields[4],fields[0],fields[1]];
        [self.item.menu itemAtIndex:0].title=fields[4];
    }
}
- (void)applicationDidFinishLaunching:(NSNotification*)note {
    self.item=[[NSStatusBar systemStatusBar] statusItemWithLength:NSVariableStatusItemLength];
    self.item.button.image=[NSImage imageWithSystemSymbolName:@"desktopcomputer" accessibilityDescription:@"iBuddy"];
    self.item.button.imagePosition=NSImageLeft;
    self.item.menu=[NSMenu new];
    [self add:@"iBuddy" action:nil];
    self.connection=[self add:@"正在连接…" action:nil];
    self.count=[self add:@"会话" action:nil];
    [self.item.menu addItem:NSMenuItem.separatorItem];
    [self add:@"打开像素办公室" action:@"office"];
    [self add:@"设备与电脑设置" action:@"settings"];
    self.mute=[self add:@"静音" action:@"mute"];
    [self.item.menu addItem:NSMenuItem.separatorItem];
    [self add:@"退出 iBuddy" action:@"quit"];
    self.buffer=[NSMutableData data];
    [[NSFileHandle fileHandleWithStandardInput] setReadabilityHandler:^(NSFileHandle *handle){
        NSData *data=handle.availableData;
        if(!data.length)handle.readabilityHandler=nil;
        dispatch_async(dispatch_get_main_queue(),^{ [self update:data]; });
    }];
    puts("ready");fflush(stdout);
}
@end
int main(void){
    @autoreleasepool {
        NSApplication *app=[NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
        Buddy *buddy=[Buddy new];app.delegate=buddy;
        [app run];
        (void)buddy.item;
    }
    return 0;
}
